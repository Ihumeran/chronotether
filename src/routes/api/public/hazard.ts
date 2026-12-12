import { createFileRoute } from '@tanstack/react-router';
import { hazardIdeaSchema, HAZARD_DESIGN_RULES } from '@/game/hazard-concept';
import { customHazardSchema, CUSTOM_HAZARD_RULES, enforceIdeaBehavior } from '@/game/custom-hazards';
import { z } from 'zod';

export const Route = createFileRoute('/api/public/hazard')({
  server: { handlers: { POST: async ({ request }) => {
    const origin = request.headers.get('origin');
    if (origin !== new URL(request.url).origin) return new Response('Only in-game requests are accepted.', { status: 403 });
    if (Number(request.headers.get('content-length') ?? 0) > 4096) return new Response('Please shorten your idea.', { status: 413 });
    let data: unknown;
    try { const raw = await request.text(); if (raw.length > 4096) return new Response('Please shorten your idea.', { status: 413 }); data = JSON.parse(raw); }
    catch { return new Response('Please enter a hazard idea.', { status: 400 }); }
    const parsed = hazardIdeaSchema.safeParse(data);
    if (!parsed.success) return new Response('Describe your hazard in 10–600 characters.', { status: 400 });
    const { streamResponse, GatewayError } = await import('@lovable.dev/ai-gateway');
    const explain = (error: unknown) => {
      if (error instanceof GatewayError) {
        console.error('Hazard workshop gateway failure', { code: error.code, ids: error.ids });
        if (error.httpStatus === 402) return 'AI credits are unavailable. The workspace owner can add credits before trying again.';
        if (error.httpStatus === 429) return 'The workshop is busy. Please wait before requesting another concept.';
      } else console.error('Hazard workshop failed', error);
      return 'The concept could not be completed. Your idea is still here; please try again later.';
    };
    try {
      const playable = parsed.data.playable === true;
      const stream = await streamResponse({ model: 'openai/gpt-6-astra', instructions: playable ? CUSTOM_HAZARD_RULES : HAZARD_DESIGN_RULES, input: parsed.data.idea,
        ...(playable ? { text: { format: { type: 'json_schema' as const, name: 'playable_hazard', schema: z.toJSONSchema(customHazardSchema), strict: true } } } : {}),
      });
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({ async start(controller) {
        let completed = false;
        let output = '';
        try {
          for await (const event of stream) {
            if (event.type === 'response.output_text.delta') {
              output += event.delta;
              controller.enqueue(encoder.encode(JSON.stringify(playable ? { progress: true } : { text: event.delta }) + '\n'));
            }
            if (event.type === 'response.refusal.delta') throw new Error('The model declined this hazard idea.');
            if (event.type === 'response.completed') completed = true;
            // The SDK throws GatewayError for failed/error frames during iteration.
            if (event.type === 'response.incomplete') throw new Error('Incomplete concept');
          }
          if (completed && playable) {
            const design = enforceIdeaBehavior(customHazardSchema.parse(JSON.parse(output)), parsed.data.idea);
            controller.enqueue(encoder.encode(JSON.stringify({ design, done: true }) + '\n'));
          } else controller.enqueue(encoder.encode(JSON.stringify(completed ? { done: true } : { error: 'The concept was not completed. Please try again later.' }) + '\n'));
        } catch (error) { controller.enqueue(encoder.encode(JSON.stringify({ error: explain(error) }) + '\n')); }
        finally { controller.close(); }
      } });
      return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
    } catch (error) { return new Response(explain(error), { status: 503 }); }
  } } },
});
