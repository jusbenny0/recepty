import http from "node:http";
import { GET as getRecipes, POST as postRecipe } from "../src/app/api/recipes/route";
import {
  GET as getRecipe,
  PATCH as patchRecipe,
  DELETE as deleteRecipe,
} from "../src/app/api/recipes/[id]/route";
import {
  GET as getNotes,
  POST as postNote,
} from "../src/app/api/recipes/[id]/notes/route";
import {
  PATCH as patchNote,
  DELETE as deleteNote,
} from "../src/app/api/recipes/[id]/notes/[noteId]/route";
import { GET as getPhoto } from "../src/app/api/photos/[key]/route";

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/recepty";

const PORT = 3015;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const pathname = url.pathname;
  const method = req.method || "GET";

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const bodyBuffer = Buffer.concat(chunks);

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value) {
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else {
        headers.set(key, value);
      }
    }
  }

  const webRequest = new Request(url.toString(), {
    method,
    headers,
    body: ["GET", "HEAD"].includes(method) ? undefined : bodyBuffer,
    // @ts-expect-error duplex required in Node for request with body
    duplex: "half",
  });

  try {
    let webResponse: Response | null = null;

    // Route: /api/recipes
    if (pathname === "/api/recipes") {
      if (method === "GET") webResponse = await getRecipes();
      if (method === "POST") webResponse = await postRecipe(webRequest);
    }

    // Route: /api/photos/[key]
    const photoMatch = pathname.match(/^\/api\/photos\/([^/]+)$/);
    if (photoMatch && method === "GET") {
      webResponse = await getPhoto(webRequest, {
        params: Promise.resolve({ key: decodeURIComponent(photoMatch[1]) }),
      });
    }

    // Route: /api/recipes/[id]/notes/[noteId]
    const noteItemMatch = pathname.match(
      /^\/api\/recipes\/([^/]+)\/notes\/([^/]+)$/
    );
    if (noteItemMatch) {
      const params = Promise.resolve({
        id: noteItemMatch[1],
        noteId: noteItemMatch[2],
      });
      if (method === "PATCH") webResponse = await patchNote(webRequest, { params });
      if (method === "DELETE")
        webResponse = await deleteNote(webRequest, { params });
    }

    // Route: /api/recipes/[id]/notes
    const notesMatch = pathname.match(/^\/api\/recipes\/([^/]+)\/notes$/);
    if (notesMatch && !webResponse) {
      const params = Promise.resolve({ id: notesMatch[1] });
      if (method === "GET") webResponse = await getNotes(webRequest, { params });
      if (method === "POST") webResponse = await postNote(webRequest, { params });
    }

    // Route: /api/recipes/[id]
    const recipeMatch = pathname.match(/^\/api\/recipes\/([^/]+)$/);
    if (recipeMatch && !webResponse) {
      const params = Promise.resolve({ id: recipeMatch[1] });
      if (method === "GET") webResponse = await getRecipe(webRequest, { params });
      if (method === "PATCH")
        webResponse = await patchRecipe(webRequest, { params });
      if (method === "DELETE")
        webResponse = await deleteRecipe(webRequest, { params });
    }

    if (!webResponse) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "Route not found" }));
      return;
    }

    res.statusCode = webResponse.status;
    webResponse.headers.forEach((val, key) => {
      res.setHeader(key, val);
    });

    const resArrayBuffer = await webResponse.arrayBuffer();
    res.end(Buffer.from(resArrayBuffer));
  } catch (err: unknown) {
    console.error("Test server error:", err);
    res.statusCode = 500;
    const msg = err instanceof Error ? err.message : String(err);
    res.end(JSON.stringify({ error: msg }));
  }
});

server.listen(PORT, () => {
  console.log(`Test API server listening on http://localhost:${PORT}`);
});
