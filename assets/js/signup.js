(() => {
  const widgets = document.querySelectorAll("[data-signup]");
  if (!widgets.length) return;

  let turnstile;
  const loadTurnstile = () => turnstile ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.onload = () => resolve(window.turnstile);
    s.onerror = () => { turnstile = undefined; reject(new Error("turnstile")); };
    document.head.append(s);
  });

  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  function describe(s) {
    if (s.closed) return "Sign-up has closed.";
    const left = s.slots - s.filled;
    if (left <= 0) return `All ${s.slots} spots are filled. Thank you!`;
    return `${s.filled} of ${s.slots} spots filled.`;
  }

  // The same sign-up can appear in several posts on one page.
  function refresh(id, s) {
    widgets.forEach((w) => {
      if (w.dataset.signup !== id) return;
      w.querySelector(".signup-status").textContent = describe(s);
      if (s.closed || s.filled >= s.slots) w.querySelector(".signup-open")?.remove();
    });
  }

  function openForm(widget, id, siteKey) {
    const name = el("input", { name: "name", required: true, maxLength: 80, autocomplete: "name" });
    const contact = el("input", { name: "contact", required: true, maxLength: 120 });
    const challenge = el("div");
    const submit = el("button", { type: "submit", textContent: "Sign up" });
    const message = el("p");
    message.setAttribute("role", "alert");
    const form = el("form", {},
      el("label", {}, "Your name", name),
      el("label", {}, "Phone or email", contact),
      el("small", { textContent: "Only ward leaders can see this. It is deleted about 30 days after sign-up closes." }),
      challenge, submit, message);
    widget.append(form);
    name.focus();

    let token = "", box;
    submit.disabled = true;
    loadTurnstile().then((t) => {
      box = t.render(challenge, {
        sitekey: siteKey,
        callback: (v) => { token = v; submit.disabled = false; },
        "expired-callback": () => { token = ""; submit.disabled = true; },
      });
    }).catch(() => { message.textContent = "The security check could not load. Please reload the page and try again."; });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      submit.disabled = true;
      message.textContent = "";
      try {
        const res = await fetch(`/api/signups/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.value, contact: contact.value, token }),
        });
        const data = await res.json();
        if (data.signup) refresh(id, data.signup);
        if (res.ok) {
          const done = el("p", { textContent: "You're signed up. Thank you! To cancel, contact a ward leader.", tabIndex: -1 });
          form.replaceWith(done);
          done.focus();
          return;
        }
        message.textContent = data.error;
      } catch {
        message.textContent = "Something went wrong. Please try again.";
      }
      // A token works once, so get a new one before the next attempt.
      token = "";
      window.turnstile?.reset(box);
    });
  }

  const ids = new Set([...widgets].map((w) => w.dataset.signup));
  ids.forEach(async (id) => {
    const mine = [...widgets].filter((w) => w.dataset.signup === id);
    try {
      const res = await fetch(`/api/signups/${id}`);
      if (!res.ok) throw new Error(res.status);
      const { signup, siteKey } = await res.json();
      if (!signup.closed && signup.filled < signup.slots) {
        mine.forEach((w) => {
          const open = el("button", { type: "button", className: "signup-open", textContent: "Volunteer" });
          open.addEventListener("click", () => { open.remove(); openForm(w, id, siteKey); });
          w.append(open);
        });
      }
      refresh(id, signup);
    } catch {
      mine.forEach((w) => {
        w.querySelector(".signup-status").textContent = "Online sign-up isn't available right now. Please contact a ward leader.";
      });
    }
  });
})();
