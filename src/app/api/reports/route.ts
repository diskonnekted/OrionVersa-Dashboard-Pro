import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/session";

export async function GET() {
  try {
    const reports = await prisma.publicReport.findMany({
      orderBy: { timestamp: 'desc' }
    });
    const parsedReports = (reports as any[]).map((r: any) => ({
      ...r,
      verif: typeof r.verif === 'string' ? JSON.parse(r.verif) : r.verif
    }));
    return NextResponse.json(parsedReports);
  } catch (error) {
    console.error("Gagal mengambil laporan:", error);
    return NextResponse.json({ error: "Gagal mengambil data laporan" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { id, lat, lng, type, district, village, address, desc, name, phone, photo, status, isValidated, verif } = body;

    if (id && id > 1000000000000) {
      const report = await prisma.publicReport.create({
        data: {
          lat: parseFloat(lat),
          lng: parseFloat(lng),
          type, district, village, address, desc, name, phone,
          photo: photo || "",
          status: status || "Diterima",
          isValidated: isValidated || false,
          verif: JSON.stringify(verif || { reporter: false, village: false, residents: false })
        }
      });
      return NextResponse.json(report);
    } else if (id) {
      const admin = await getAdminSession(request);
      if (!admin) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const report = await prisma.publicReport.update({
        where: { id: parseInt(id) },
        data: {
          status,
          isValidated,
          verif: typeof verif === 'string' ? verif : JSON.stringify(verif)
        }
      });
      return NextResponse.json(report);
    } else {
      const report = await prisma.publicReport.create({
        data: {
          lat: parseFloat(lat),
          lng: parseFloat(lng),
          type, district, village, address, desc, name, phone,
          photo: photo || "",
          verif: JSON.stringify({ reporter: false, village: false, residents: false })
        }
      });
      return NextResponse.json(report);
    }
  } catch (error: any) {
    console.error("Save Report Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const admin = await getAdminSession(request);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID missing" }, { status: 400 });
  try {
    await prisma.publicReport.delete({ where: { id: parseInt(id) } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
