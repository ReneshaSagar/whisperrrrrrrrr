import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { getDb, saveDb, recordIntegrationHealth } from '@/lib/db';

export const runtime = 'nodejs';

/**
 * Cross-browser server-side audio transcription fallback when browser Web Speech API
 * is unavailable (e.g. Firefox, Safari) using Gemini audio transcription.
 * Only transcribes candidate microphone chunks when explicit GEMINI_API_KEY is configured.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await params;
    const formData = await req.formData();
    const audioFile = formData.get('audio');
    const languageHint = String(formData.get('language') || 'English');

    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json({ ok: false, error: 'Audio blob is required.' }, { status: 400 });
    }

    const geminiKey =
      process.env.GEMINI_DIRECT_API_KEY ||
      (process.env.GEMINI_API_KEY?.startsWith('AIza') ? process.env.GEMINI_API_KEY : undefined) ||
      process.env.GEMINI_API_KEY;

    if (!geminiKey) {
      return NextResponse.json(
        {
          ok: false,
          unavailable: true,
          error: 'GEMINI_API_KEY not configured for server-side audio transcription fallback.',
        },
        { status: 503 }
      );
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    if (arrayBuffer.byteLength < 1000) {
      return NextResponse.json({ ok: true, text: '' });
    }

    const base64Audio = Buffer.from(arrayBuffer).toString('base64');
    const mimeType = audioFile.type || 'audio/webm';

    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const result = await model.generateContent([
      {
        inlineData: {
          mimeType,
          data: base64Audio,
        },
      },
      {
        text: `Transcribe the spoken candidate audio accurately (${languageHint}, preserving technical engineering terms such as TypeScript, Go, Redis, Kafka, Kubernetes, Raft, O(1), etc.). Return ONLY the verbatim spoken text, or an empty string if there is only background noise/silence.`,
      },
    ]);

    const text = result.response.text().trim();
    return NextResponse.json({
      ok: true,
      text: /^(\[?silence\]?|none|empty)$/i.test(text) ? '' : text,
      source: 'SERVER_AUDIO_STT',
    });
  } catch (err: any) {
    try {
      const db = getDb();
      recordIntegrationHealth(db, 'TRANSCRIPTION', 'DEGRADED', err?.message || 'Chunk STT failed');
      saveDb(db);
    } catch {}
    return NextResponse.json(
      { ok: false, error: err?.message || 'Audio chunk transcription failed' },
      { status: 500 }
    );
  }
}
