import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


root = Path(__file__).resolve().parents[1] / "apps/mediapeek/src"
source = sys.argv[1]
core = set(range(32, 127)) | set(map(ord, " ©®· –—‘’“”•…™↑↓"))
with TTFont(source) as original:
    coverage = set(original.getBestCmap())
    core.update(point for point in coverage if chr(point).isalpha() or 0x300 <= point <= 0x36F)
    axis, = original["fvar"].axes
    if (axis.axisTag, axis.minValue, axis.maxValue) != ("wght", 400, 700):
        raise ValueError("Expected Inter Latin instantiated at wght=400:700")


def ranges(points):
    spans = []
    for point in sorted(points):
        if spans and point == spans[-1][1] + 1:
            spans[-1][1] = point
        else:
            spans.append([point, point])
    return ", ".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in spans)


for name, points in (("core", core), ("extended", coverage - core)):
    options = subset.Options()
    options.glyph_names = True
    options.layout_features = ["calt", "ccmp", "kern", "locl", "mark", "mkmk", "tnum"]
    cutter = subset.Subsetter(options=options)
    # Chromium on macOS needs both reference glyphs for pixel-identical symbol rasterization.
    glyphs = points | {ord("o"), ord("X")}
    cutter.populate(unicodes=glyphs)
    with TTFont(source, recalcTimestamp=False, recalcBBoxes=False) as font:
        cutter.subset(font)
        if set(font.getBestCmap()) != glyphs:
            raise ValueError("Unexpected Inter Latin character coverage")
        font.save(root / f"inter-{name}.woff2")
    print(f"""@font-face {{
  font-family: "Inter Variable";
  font-weight: 400 700;
  font-display: swap;
  src: url("./inter-{name}.woff2") format("woff2");
  unicode-range: {ranges(points)};
}}
""")
