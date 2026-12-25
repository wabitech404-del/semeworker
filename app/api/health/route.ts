import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json({
    ok: true,
    app: 'tenkir-bingo',
    stage: 1,
    status: 'foundation',
    timestamp: new Date().toISOString(),
  });
}
