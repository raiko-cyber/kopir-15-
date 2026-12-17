// Отправка писем через Brevo по HTTPS (порты SMTP на бесплатном Render закрыты).
// Ключ и отправитель — только из переменных окружения BREVO_API_KEY и MAIL_FROM.
const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

// Для тестов адрес можно подменить, но только на локальный
function endpoint() {
  const o = process.env.BREVO_API_URL;
  return o && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(o) ? o : BREVO_URL;
}

function sender() {
  const raw = (process.env.MAIL_FROM ?? "").trim();
  const m = raw.match(/^(.*)<([^>]+)>$/);
  if (m) return { name: m[1].trim().replace(/^"|"$/g, "") || "Bridge 15", email: m[2].trim() };
  return { name: "Bridge 15", email: raw };
}

export type Mail = { to: string; subject: string; text: string; html: string };

/** true — письмо принято сервисом. Содержимое письма в лог не пишем. */
export async function sendMail(m: Mail): Promise<boolean> {
  const key = process.env.BREVO_API_KEY, from = sender();
  if (!key || !from.email) {
    console.warn("Почта: не заданы BREVO_API_KEY или MAIL_FROM, письмо не отправлено");
    return false;
  }
  try {
    const res = await fetch(endpoint(), {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: from, to: [{ email: m.to }], subject: m.subject, textContent: m.text, htmlContent: m.html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.error("Почта: сервис ответил", res.status);
    return res.ok;
  } catch (e) {
    console.error("Почта: нет связи с сервисом", (e as Error).name);
    return false;
  }
}
