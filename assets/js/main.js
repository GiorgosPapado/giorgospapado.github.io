import { startField } from "./hero-canvas.js";
import { setupContactForm } from "./contact.js";
import { setupCardVisuals } from "./card-visuals.js";
import { setupDemo } from "./demo.js";
import { setupPauseButton } from "./motion.js";
import { setupCvCount, track } from "./stats.js";
import { setupClips, setupGlow, setupNav, setupReveal } from "./page.js";

setupPauseButton(document.getElementById("motion-toggle"));
startField(document.getElementById("field"));
setupReveal(document.querySelectorAll("[data-reveal]"));
setupNav(document.querySelector(".top nav"), [...document.querySelectorAll("main > section[id]")]);
setupClips(document.querySelectorAll("video.clip"));
setupGlow(document.querySelectorAll(".card"));
setupCardVisuals(document.querySelectorAll(".card-visual"));
setupDemo(document.getElementById("demo-app"), track);
setupContactForm(document.getElementById("contact-form"), { onSent: () => track("message-sent") });
setupCvCount(document.querySelectorAll("a[download]"));
