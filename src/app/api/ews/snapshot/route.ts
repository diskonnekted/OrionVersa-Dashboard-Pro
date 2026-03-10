import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const contentType = request.headers.get("content-type") || "";
    const isJpeg = contentType.includes("image/jpeg") || contentType.includes("image/jpg");
    if (!isJpeg) return NextResponse.json({ error: "Only image/jpeg supported" }, { status: 415 });

    const buffer = Buffer.from(await request.arrayBuffer());
    if (buffer.length === 0) return NextResponse.json({ error: "Empty body" }, { status: 400 });
    if (buffer.length > 250_000) return NextResponse.json({ error: "Image too large" }, { status: 413 });

    const station = await prisma.ews_stations.findFirst({
      where: { OR: [{ sensor_code: id }, { name: id }] },
      select: { id: true },
    });
    const nodeExists = await prisma.ewsNode.findUnique({ where: { id }, select: { id: true } });
    if (!station && !nodeExists) return NextResponse.json({ error: "Unknown device" }, { status: 403 });

    const base64 = buffer.toString("base64");

    await prisma.ewsNode.upsert({
      where: { id },
      update: {
        snapshotBase64: base64,
        snapshotContentType: "image/jpeg",
        snapshotUpdatedAt: new Date(),
      },
      create: {
        id,
        type: "cctv",
        lastValue: 0,
        battery: 100,
        wifi: -50,
        cpuTemp: 40,
        ram: "240KB",
        history: "[]",
        snapshotBase64: base64,
        snapshotContentType: "image/jpeg",
        snapshotUpdatedAt: new Date(),
      },
    });

    return NextResponse.json({ success: true, bytes: buffer.length });
  } catch (e: any) {
    console.error("EWS Snapshot API Error:", e.message);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) return new NextResponse("Missing id", { status: 400 });

    const node = await prisma.ewsNode.findUnique({
      where: { id },
      select: { snapshotBase64: true, snapshotContentType: true },
    });

    if (!node?.snapshotBase64) return new NextResponse("Not found", { status: 404 });

    const buffer = Buffer.from(node.snapshotBase64, "base64");
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "content-type": node.snapshotContentType || "image/jpeg",
        "cache-control": "no-store",
      },
    });
  } catch (e: any) {
    console.error("EWS Snapshot API Error:", e.message);
    return new NextResponse("Server error", { status: 500 });
  }
}

