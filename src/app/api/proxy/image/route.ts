import { NextResponse } from "next/server";

const ALLOWED_HOSTS = new Set(["mymaps.usercontent.google.com"]);

export async function GET(request: Request) {
  const source = new URL(request.url).searchParams.get("url");
  if (!source) return new NextResponse("Missing image URL", { status: 400 });

  let target: URL;
  try {
    target = new URL(source);
  } catch {
    return new NextResponse("Invalid image URL", { status: 400 });
  }
  if (target.protocol !== "https:" || !ALLOWED_HOSTS.has(target.hostname)) {
    return new NextResponse("Image host is not allowed", { status: 403 });
  }

  try {
    const upstream = await fetch(target, {
      headers: { accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8" },
      next: { revalidate: 86400 },
    });
    if (!upstream.ok) return new NextResponse("Image unavailable", { status: upstream.status });
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return new NextResponse("Response is not an image", { status: 415 });
    return new NextResponse(await upstream.arrayBuffer(), {
      headers: {
        "content-type": contentType,
        "cache-control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch (error) {
    console.error("Image proxy failed", error);
    return new NextResponse("Image proxy unavailable", { status: 502 });
  }
}
