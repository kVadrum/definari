# The masthead picture

The scenes behind the picture on the glossary page, built by script in [Blender](https://www.blender.org) 5.3.1.
Nothing here is served, and the build does not read it.

`v2-survey/` is the picture in use since v1.10.0: dark hills being surveyed, charted in contour lines on one side of a wandering frontier.
It renders in two layers, the light and a mask of the lines, and `compose.py` colours both themes from them, so a change of colour needs no new render.
It also writes the lines alone, which `site/masthead.js` lights up around the pointer.

```bash
bash v2-survey/render.sh "$PWD/../../site"    # from this folder; needs Blender, numpy and Pillow
```

`v1-book/` is the picture v1.9.0 shipped: a book fanned full circle, whole inside a hoop, dust outside it, and complete only in its reflection.

```bash
cd v1-book
for t in dark light; do
  blender -b --factory-startup -P scene.py -- w=3724 h=862 spp=64 crop=.44,.85 dust=220000 theme=$t out=$t.png
  python3 cut.py $t.png header-$t.webp $t 80    # also writes header-$t-2x.webp; needs numpy and Pillow
done
```

The numbers worth turning are `key=value` arguments, with their defaults in the script.
The random seeds are fixed, so the same arguments give the same picture.
