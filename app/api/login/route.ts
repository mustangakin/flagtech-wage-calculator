import { NextResponse } from "next/server";

const COOKIE_NAME = "wage_calc_session";

export async function POST(req: Request) {
  const expected = process.env.APP_PASSWORD;

  if (!expected) {
    return NextResponse.json(
      {
        error:
          "APP_PASSWORD is not set on the server. Add it to .env.local (locally) or to your Vercel project's environment variables, then redeploy.",
      },
      { status: 500 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const { password } = body as { password?: string };

  if (!password || password !== expected) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, expected, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: "/",
  });
  return res;
}
