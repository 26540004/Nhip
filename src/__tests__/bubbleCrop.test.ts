import { cropRect } from '../features/bubble/crop';

describe('screenshot crop', () => {
  it('scales the selection up to the full-size picture', () => {
    // 2560×1440 shown at 320×180 (scale 1/8).
    expect(cropRect({ x: 40, y: 20, width: 80, height: 40 }, { width: 320, height: 180 }, { width: 2560, height: 1440 })).toEqual({
      x: 320,
      y: 160,
      width: 640,
      height: 320,
    });
  });

  it('ignores letterboxing and clamps to the picture', () => {
    // A tall 1000×2000 picture in a 300×230 box: shown 115×230, 92.5 px empty on each side.
    const r = cropRect({ x: 0, y: 0, width: 300, height: 230 }, { width: 300, height: 230 }, { width: 1000, height: 2000 });
    expect(r).toEqual({ x: 0, y: 0, width: 1000, height: 2000 });
  });

  it('a tiny or empty selection is no crop', () => {
    expect(cropRect({ x: 10, y: 10, width: 0.5, height: 0.5 }, { width: 320, height: 180 }, { width: 640, height: 360 })).toBeNull();
    expect(cropRect({ x: 0, y: 0, width: 10, height: 10 }, { width: 0, height: 0 }, { width: 640, height: 360 })).toBeNull();
  });
});
