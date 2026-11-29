import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function jsonError(error: unknown, status = 500) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: error.issues.map((i) => (i.path.length ? `${i.path.join(".")} : ${i.message}` : i.message)).join(" · "), issues: error.issues },
      { status: 400 },
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  return NextResponse.json({ error: message }, { status });
}
