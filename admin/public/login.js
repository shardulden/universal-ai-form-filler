document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.currentTarget,
    button = form.querySelector("button");
  button.disabled = true;
  const body = JSON.stringify(Object.fromEntries(new FormData(form)));
  form.elements.password.value = "";
  try {
    const response = await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    if (!response.ok) throw Error();
    location.replace("/admin");
  } catch {
    form.querySelector("p").textContent =
      "Owner sign-in failed. Check your credentials or try later.";
  } finally {
    button.disabled = false;
  }
};
