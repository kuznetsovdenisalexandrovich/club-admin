// Local conversion only. Never upload an unchecked original after a failed conversion.
import { Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, BufferTarget,
  Conversion, canEncodeAudio } from './vendor/story-1.66.8/media.js';

let aac;
function openMedia(file) {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

export async function optimizeStory(file, progress, signal) {
  const input = openMedia(file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('Missing video');
    const audio = await input.getPrimaryAudioTrack();
    const [w, h, stats, duration] = await Promise.all([
      track.getDisplayWidth(), track.getDisplayHeight(), track.computePacketStats(), input.computeDuration()
    ]);
    if (!(w && h && duration > 0 && Number.isFinite(duration) && stats.packetCount)) throw new Error('Invalid video');
    const scale = Math.min(1, 1920 / Math.max(w, h), 1080 / Math.min(w, h));
    const even = x => Math.max(2, 2 * Math.floor(x * scale / 2));
    const width = even(w), height = even(h);
    const bitrate = Math.max(320000, Math.round(2000000 * width * height / (1080 * 1920)));
    const copyAudio = audio && await audio.getCodec() === 'aac' && await audio.getNumberOfChannels() <= 2;
    const fps = stats.averagePacketRate;
    // Already compact MP4s can be remuxed without another lossy encode.
    const copyVideo = await track.getCodec() === 'avc' && width === w && height === h &&
      fps <= 30.05 && stats.averageBitrate <= bitrate;
    if (audio && !copyAudio && !(await canEncodeAudio('aac'))) {
      aac ??= import('./vendor/story-1.66.8/aac.js').then(m => m.registerAacEncoder());
      await aac;
    }
    const target = new BufferTarget();
    const output = new Output({format: new Mp4OutputFormat({fastStart:'in-memory'}), target});
    const conversion = await Conversion.init({
      input, output, tracks: 'primary', tags: {}, showWarnings: false,
      video: copyVideo ? {codec:'avc'} : {
        codec:'avc', width, height, fit:'contain', allowTransformationMetadata:false,
        bitrate, keyFrameInterval:2, forceTranscode:true, ...(fps > 30.05 ? {frameRate:30} : {})
      },
      audio: copyAudio ? {codec:'aac'} : {codec:'aac', bitrate:128000, numberOfChannels:2, sampleRate:48000}
    });
    if (!conversion.isValid || conversion.discardedTracks.length) throw new Error('Unsupported tracks');
    conversion.onProgress = p => progress(Math.min(99, Math.floor(p * 100)));
    signal.throwIfAborted();
    const cancel = () => conversion.cancel().catch(() => {});
    signal.addEventListener('abort', cancel, {once:true});
    try { await conversion.execute(); } finally { signal.removeEventListener('abort', cancel); }
    signal.throwIfAborted();
    const result = new File([target.buffer], 'story.mp4', {type:'video/mp4'});
    const check = openMedia(result);
    try {
      const out = await check.getPrimaryVideoTrack();
      const sound = await check.getPrimaryAudioTrack();
      const ow = await out?.getDisplayWidth(), oh = await out?.getDisplayHeight();
      const length = await check.computeDuration();
      if (!out || await out.getCodec() !== 'avc' || ow !== width || oh !== height ||
          (audio && (!sound || await sound.getCodec() !== 'aac' ||
            Math.abs(await sound.computeDuration() - await audio.computeDuration()) > 0.25)) ||
          !Number.isFinite(length) || Math.abs(length - duration) > 0.25 ||
          Math.abs(await out.computeDuration() - await track.computeDuration()) > 0.25) {
        throw new Error('Incomplete conversion');
      }
      return { file:result, duration: Math.max(1, Math.round(length)) };
    } finally { check.dispose(); }
  } finally { input.dispose(); }
}
