import { definePlugin } from "nitro";

// Redirect before static files and locale routing so the API sees one trusted origin.
export default definePlugin((app) => {
  const serve = app.fetch;
  app.fetch = (request) => {
    const { hostname, pathname, search } = new URL(request.url);
    if (hostname !== "www.kompozicijas.xyz") return serve(request);
    return Response.redirect(`https://kompozicijas.xyz${pathname}${search}`, 308);
  };
});
