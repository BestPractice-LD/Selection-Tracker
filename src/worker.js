import { createHandler } from "./app.js";

const handle = createHandler();

export default {
  // Static files (public/) are served by the assets binding; only /api/* reaches here.
  fetch: (request, env) => handle(request, env),
};
