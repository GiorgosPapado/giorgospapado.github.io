import { startField } from "./hero-canvas.js";
import { setupContactForm } from "./contact.js";
import { setupDemo } from "./demo.js";
import { setupPauseButton } from "./motion.js";
import { setupClips, setupGlow, setupNav, setupReveal } from "./page.js";

setupPauseButton(document.getElementById("motion-toggle"));
startField(document.getElementById("field"));
setupReveal(document.querySelectorAll("[data-reveal]"));
setupNav(document.querySelector(".top nav"), [...document.querySelectorAll("main > section[id]")]);
setupClips(document.querySelectorAll("video.clip"));
setupGlow(document.querySelectorAll(".card"));
setupDemo(document.getElementById("demo-app"));
setupContactForm(document.getElementById("contact-form"));
