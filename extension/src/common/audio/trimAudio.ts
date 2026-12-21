// Trims a recorded clip to a [startMs, endMs] slice before upload (design
// D7 of capture-and-tooltip-ux) — decode, copy the selected samples into a
// fresh buffer, re-encode as PCM16 WAV. Irreversible by construction: the
// padding outside the slice is simply never copied.
async function decode(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(arrayBuffer);
  } finally {
    ctx.close();
  }
}

function sliceBuffer(buffer: AudioBuffer, startMs: number, endMs: number): AudioBuffer {
  const sampleRate = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor((startMs / 1000) * sampleRate));
  const endSample = Math.min(buffer.length, Math.floor((endMs / 1000) * sampleRate));
  const frameCount = Math.max(0, endSample - startSample);

  const sliced = new AudioBuffer({
    length: Math.max(frameCount, 1),
    numberOfChannels: buffer.numberOfChannels,
    sampleRate,
  });

  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel).subarray(startSample, startSample + frameCount);
    sliced.copyToChannel(new Float32Array(data), channel);
  }

  return sliced;
}

function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const bitDepth = 16;
  const samples = buffer.length;
  const blockAlign = (numChannels * bitDepth) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples * blockAlign;

  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let channel = 0; channel < numChannels; channel++) {
    channelData.push(buffer.getChannelData(channel));
  }

  let offset = 44;
  for (let i = 0; i < samples; i++) {
    for (let channel = 0; channel < numChannels; channel++) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

export async function trimAudioBlob(blob: Blob, startMs: number, endMs: number): Promise<Blob> {
  const buffer = await decode(blob);
  const sliced = sliceBuffer(buffer, startMs, endMs);
  return encodeWav(sliced);
}

export async function computeWaveformPeaks(blob: Blob, bucketCount: number): Promise<number[]> {
  const buffer = await decode(blob);
  const data = buffer.getChannelData(0);
  const bucketSize = Math.max(1, Math.floor(data.length / bucketCount));
  const peaks: number[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const start = i * bucketSize;
    let max = 0;
    for (let j = start; j < Math.min(start + bucketSize, data.length); j++) {
      const value = Math.abs(data[j]);
      if (value > max) max = value;
    }
    peaks.push(max);
  }
  return peaks;
}
