// Contact form, sent through Web3Forms. Nothing is requested until someone
// submits; while ACCESS_KEY is empty the form stays hidden.

// Web3Forms access keys are public by design (they only allow sending to the
// owner's inbox and can be limited to this domain). Get one for free at
// https://web3forms.com and paste it between the quotes.
export const ACCESS_KEY = "6da68ebd-9e63-4c1f-8d68-0a3927144472";

const ENDPOINT = "https://api.web3forms.com/submit";
const SUBJECT = "Message from gpapadopoulos.dev";
const TIMEOUT_MS = 15000;

// Pure: the JSON body Web3Forms expects. `botcheck` is the honeypot checkbox.
export function buildPayload({ name, email, message, botcheck = false }, accessKey = ACCESS_KEY) {
  return {
    access_key: accessKey,
    subject: SUBJECT,
    from_name: name.trim(),
    name: name.trim(),
    email: email.trim(),
    message: message.trim(),
    botcheck: Boolean(botcheck),
  };
}

// Pure apart from the injected fetch. Never throws; resolves to
// { ok: true } (sent, or silently dropped as spam) or { ok: false, reason }
// with reason one of "timeout", "network", "response" (not JSON) or "rejected".
export async function sendMessage(payload, fetchImpl, timeoutMs = TIMEOUT_MS) {
  if (payload.botcheck) return { ok: true, skipped: true }; // a bot filled the honeypot: send nothing
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json();
    return data && data.success === true ? { ok: true } : { ok: false, reason: "rejected" };
  } catch (err) {
    if (timedOut) return { ok: false, reason: "timeout" };
    return { ok: false, reason: err instanceof SyntaxError ? "response" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

// DOM wiring. Status text is always set with textContent, never as HTML.
export function setupContactForm(form, { accessKey = ACCESS_KEY, fetchImpl = (...args) => fetch(...args), onSent = () => {} } = {}) {
  if (!form || !accessKey) return; // no key yet: the form stays hidden
  const status = form.querySelector("[role=status]");
  const button = form.querySelector("button[type=submit]");
  let sending = false;
  form.hidden = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const payload = buildPayload(
      {
        name: String(data.get("name")),
        email: String(data.get("email")),
        message: String(data.get("message")),
        botcheck: data.get("botcheck") !== null,
      },
      accessKey,
    );
    if (!payload.name || !payload.message) { // only spaces passes "required"
      status.textContent = "Please fill in your name and a message.";
      return;
    }
    sending = true;
    button.disabled = true;
    status.textContent = "Sending...";
    const result = await sendMessage(payload, fetchImpl);
    sending = false;
    button.disabled = false;
    if (result.ok) {
      form.reset();
      status.textContent = "Thank you, your message was sent.";
      if (!result.skipped) onSent();
    } else {
      status.textContent = "Your message could not be sent. Your text is still here; please try again or message me on LinkedIn.";
    }
  });
}
