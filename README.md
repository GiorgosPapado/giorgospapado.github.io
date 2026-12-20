# giorgospapado.github.io

Personal site of Georgios Papadopoulos: one static page in plain HTML, CSS and vanilla JavaScript. No framework and no build step. The only third-party requests are visitor counts (Umami) and the contact form when someone submits it (Web3Forms). Live at https://gpapadopoulos.dev.

## Run locally

```
python -m http.server 8000
```

Open http://127.0.0.1:8000/. The scripts are ES modules, so they need a server; without JavaScript all content is still visible.

## Contact form and CV

The Contact section has a form sent through [Web3Forms](https://web3forms.com). Put the access key in `ACCESS_KEY` at the top of `assets/js/contact.js` (keys are public by design; get one for free on the Web3Forms site). While it is empty the form stays hidden and only the LinkedIn and GitHub buttons show. Nothing goes to Web3Forms until someone submits the form.

The "Download CV (PDF)" buttons link to `assets/Georgios_Papadopoulos_CV.pdf`; its source is `cv/cv.html`. Edit that, then print it to PDF (A4, no headers or footers), for example (the output path must be absolute):

```
chrome --headless --no-pdf-header-footer --print-to-pdf=<repo>/assets/Georgios_Papadopoulos_CV.pdf http://127.0.0.1:8000/cv/cv.html
```

## Visitor counts

[Umami](https://umami.is) counts visits without cookies, only on `gpapadopoulos.dev` and not when the browser sends Do Not Track. `assets/js/stats.js` adds three events: `gesture-drawn` (the recogniser's answer, never the stroke), `cv-download` and `message-sent`.

## Tests

The contact form's payload and sending logic (`tests/contact.test.js`, no real network) and the matcher behind the "Draw a gesture" demo (the ten gestures of the VRGestures paper: C, e, S, L, D, V, M, O, > and infinity) are tested with Node's built-in runner:

```
node --test tests/
```

It is a small template matcher in the style of the $1 recogniser, written for this page. It is not the VR gesture model.

## Layout

- `index.html`, `404.html`, `robots.txt`, `sitemap.xml`
- `CNAME`: the custom domain for GitHub Pages; do not delete it
- `assets/css/`: base, sections, demo
- `assets/js/`: `main.js` (entry), `contact.js` (form), `stats.js` (visitor counts), `hero-canvas.js`, `page.js`, `motion.js` (reduced motion and the pause button), `demo.js`, `recognizer.js`
- `assets/img/`, `assets/fonts/`

## Credits

- `assets/img/vr-trails.webp` and `assets/img/vr-me.webp`: from the [VRGestures paper](https://doi.org/10.1007/978-3-031-50075-6_26) (CGI 2023).
- `assets/img/sadamb-fig4-*.webp`: cropped from Figure 4 of the [SADAMB paper](https://www.mdpi.com/2073-431X/14/10/413), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts: Manrope and JetBrains Mono, SIL Open Font License 1.1 (licence files in `assets/fonts/`).
- `assets/img/tower-defence.mp4` and its poster: own capture of the [Tower Defence](https://github.com/GiorgosPapado/Tower-Defence) game, played by its trained policy.

## License

MIT, see [LICENSE](LICENSE). The images and fonts listed above keep their own terms and are not covered by it.
