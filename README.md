# giorgospapado.github.io

Personal site of Georgios Papadopoulos: one static page in plain HTML, CSS and vanilla JavaScript. No framework, no build step and no third-party requests at runtime. Live at https://giorgospapado.github.io.

## Run locally

```
python -m http.server 8000
```

Open http://127.0.0.1:8000/. The scripts are ES modules, so they need a server; without JavaScript all content is still visible.

## Tests

The matcher behind the "Draw a gesture" demo (the ten gestures of the VRGestures paper: C, e, S, L, D, V, M, O, > and infinity) is tested with Node's built-in runner:

```
node --test tests/
```

It is a small template matcher in the style of the $1 recogniser, written for this page. It is not the VR gesture model.

## Layout

- `index.html`, `404.html`
- `assets/css/`: base, sections, demo
- `assets/js/`: `main.js` (entry), `hero-canvas.js`, `page.js`, `motion.js` (reduced motion and the pause button), `demo.js`, `recognizer.js`
- `assets/img/`, `assets/fonts/`

## Credits

- `assets/img/vr-trails.webp` and `assets/img/vr-me.webp`: from the [VRGestures paper](https://doi.org/10.1007/978-3-031-50075-6_26) (CGI 2023).
- `assets/img/sadamb-fig4-*.webp`: cropped from Figure 4 of the [SADAMB paper](https://www.mdpi.com/2073-431X/14/10/413), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts: Manrope and JetBrains Mono, SIL Open Font License 1.1 (licence files in `assets/fonts/`).
- `assets/img/tower-defence.mp4` and its poster: own capture of the [Tower Defence](https://github.com/GiorgosPapado/Tower-Defence) game, played by its trained policy.

## License

MIT, see [LICENSE](LICENSE). The images and fonts listed above keep their own terms and are not covered by it.
