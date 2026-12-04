const BACKEND_URL = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
)
  .trim()
  .replace(/\/+$/, "");

async function proxyRequest(request, context) {
  const params = await context.params;
  const pathSegments = Array.isArray(params?.path) ? params.path : [];
  const incomingUrl = new URL(request.url);
  const targetUrl = `${BACKEND_URL}/${pathSegments.join("/")}${incomingUrl.search}`;

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  const authHeader = request.headers.get("authorization");
  if (contentType) headers.set("content-type", contentType);
  if (authHeader) headers.set("authorization", authHeader);

  const method = request.method.toUpperCase();
  const init = { method, headers };

  if (method !== "GET" && method !== "HEAD") {
    init.body = await request.text();
  }

  try {
    const backendRes = await fetch(targetUrl, init);
    const responseText = await backendRes.text();
    const resHeaders = new Headers();
    const backendContentType = backendRes.headers.get("content-type");
    if (backendContentType) {
      resHeaders.set("content-type", backendContentType);
    }

    return new Response(responseText, {
      status: backendRes.status,
      headers: resHeaders,
    });
  } catch (error) {
    return Response.json(
      {
        message: `Cannot connect to backend API at ${BACKEND_URL}. Ensure the API server is running.`,
        detail: error?.message || "Connection refused",
      },
      { status: 502 }
    );
  }
}

export async function GET(request, context) {
  return proxyRequest(request, context);
}

export async function POST(request, context) {
  return proxyRequest(request, context);
}

export async function PATCH(request, context) {
  return proxyRequest(request, context);
}

export async function PUT(request, context) {
  return proxyRequest(request, context);
}

export async function DELETE(request, context) {
  return proxyRequest(request, context);
}
