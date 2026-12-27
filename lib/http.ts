import { NextResponse } from "next/server";

/** 303 redirect with a relative Location, so form posts work behind Vercel's proxy. */
export function redirectTo(location: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: location } });
}
