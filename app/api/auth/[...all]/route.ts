import { createAuth } from "../../../../lib/auth";

async function handle(request: Request) {
  try {
    return await createAuth(request.url).handler(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Authentification indisponible";
    return Response.json({ error: message }, { status: 503 });
  }
}

export const GET = handle;
export const POST = handle;
