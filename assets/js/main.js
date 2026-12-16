import { startField } from "./hero-canvas.js";
import { setupDemo } from "./demo.js";
import { setupPauseButton } from "./motion.js";
import { setupGlow, setupNav, setupReveal } from "./page.js";

setupPauseButton(document.getElementById("motion-toggle"));
startField(document.getElementById("field"));
setupReveal(document.querySelectorAll("[data-reveal]"));
setupNav(document.querySelector(".top nav"), [...document.querySelectorAll("main > section[id]")]);
setupGlow(document.querySelectorAll(".card"));
setupDemo(document.getElementById("demo-app"));
