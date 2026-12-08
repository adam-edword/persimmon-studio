# persimmon studio

the website for persimmon studio. a plain static site: `index.html`, the logo in `logo.svg`, and case study images in `img/work/`.

## hosting (coolify)
static build pack, base directory `/`, publish directory `/`.

## contact form
the form posts json to `/api/contact` on the same domain: `name`, `email`, `message`, `need` (array), and `company` (a hidden honeypot that should stay empty). a cloudflare worker routed on `thepersimmon.studio/api/contact` sends it through resend. the page expects:
- `200` sent
- `422` a field is missing or invalid
- `429` too many sends, try later
- anything else: didn't send
