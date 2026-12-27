export async function onRequest(context) {
  const page = await context.next();
  const origin = new URL(context.request.url).origin;
  return new HTMLRewriter()
    .on('meta[property="og:url"]', {element(el){el.setAttribute("content",origin+"/")}})
    .on('meta[property="og:image"]', {element(el){el.setAttribute("content",origin+"/lara-social.jpg")}})
    .transform(page);
}
