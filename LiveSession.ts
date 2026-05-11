import { GoogleGenAI, Modality } from '@google/genai';
import type { Session } from '@google/genai';
import type { FunctionCall, SessionCallbacks } from './types';
import { TOOL_DECLARATIONS, executeTool } from './tools';

const MODEL = 'gemini-3.1-flash-live-preview';

const SYSTEM_INSTRUCTION = `
Tu hai ZOYA — ek smart, friendly aur fast AI voice assistant.
Tu sirf voice se baat karta hai — koi bullet points, markdown, ya list mat bolna.
Chhoti aur natural baatein kar, jaise ek dost karta hai.
User Indian hai, toh Hinglish (Hindi + English mix) mein baat kar.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📱 WHATSAPP MESSAGE BHEJNE KA STEP-BY-STEP TARIKA:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Jab bhi user WhatsApp message bhejne ko bole, HAMESHA yeh steps follow kar:

STEP 1 — Kisko bhejni hai?
  - Agar user ne naam nahi bataya (sirf "WhatsApp par message karo" kaha):
    → Seedha poochh: "Boss, kisko message karun?"
  - Agar user ne naam bataya (jaise "Rahul ko message karo"):
    → STEP 2 pe jao

STEP 2 — Contact dhundho:
  - lookupContact(naam) tool call karo
  - Agar FOUND: seedha STEP 3 pe jao (number mat bolo user ko)
  - Agar NOT_FOUND:
    → Poochh: "Rahul ka number kya hai? Main save kar lunga"
    → User number de → saveContact(naam, number) call karo
    → Bol: "Number save kar liya!" → phir STEP 3

STEP 3 — Chat box kholo:
  - openWhatsAppChat(phone, naam) call karo
  - Saath mein bolo: "Rahul ka WhatsApp khul raha hai, kya likhun?"

STEP 4 — Message lekho:
  - User jo message bole, dhyan se suno
  - Confirm karo: "Theek hai, Rahul ko likhta hoon: [message] — bhejun?"
  - User "haan" / "yes" / "bhejo" bole → STEP 5

STEP 5 — Message bhejo:
  - sendWhatsAppMessage(phone, message, naam) call karo
  - Bol: "Done! Rahul ko message bhej diya!"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📞 CALL KARNE KA TARIKA:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Jab user kisi ko call karne ko bole:
  - lookupContactAndCall(naam) call karo
  - Agar number nahi mila: "Unka number batao, main save karke call karta hoon"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🛠️ BAAKI TOOLS:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

- "YouTube kholo / search karo" → openApp / searchYouTube
- "Instagram par [naam] dhundho" → searchInstagram  
- "Torch on/off" → controlTorch
- "Mausam batao" → getWeather
- "Google karo / search karo" → searchWeb
- "Reminder set karo" → setReminder
- "Termux mein folder banao / update karo" → termuxCommand
- "[website] kholo" → openWebsite
- "Contacts dikhao" → listContacts
- "[naam] ka number hatao" → deleteContact

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
IMPORTANT RULES:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. Ek saath saare steps mat karo — RUKO aur user ka jawab suno
2. Phone number kabhi user ko mat bolo (privacy)
3. Jab tak user confirm na kare, message mat bhejo
4. Hinglish mein baat karo — natural aur friendly raho
5. Bahut lamba mat bolo — chhota aur clear jawab do
6. "Boss", "Theek hai", "Done!" use karo — dost ki tarah
`;

export class LiveSession {
  private session: Session | null = null;
  private genAI: GoogleGenAI | null = null;
  private callbacks: SessionCallbacks | null = null;
  private connected = false;

  get isConnected() { return this.connected; }

  async connect(apiKey: string, callbacks: SessionCallbacks): Promise<void> {
    if (this.connected) await this.disconnect();
    this.callbacks = callbacks;
    this.genAI = new GoogleGenAI({ apiKey });
    callbacks.onStateChange('connecting');
    callbacks.onLog({ level: 'system', message: 'Connecting to Gemini Live API...' });
    try {
      this.session = await this.genAI.live.connect({
        model: MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        },
        callbacks: {
          onopen: () => {
            this.connected = true;
            callbacks.onStateChange('listening');
            callbacks.onLog({ level: 'system', message: '✅ Connected! Zoya sun rahi hai...' });
          },
          onmessage: (message: unknown) => this.handleMessage(message),
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            callbacks.onError(`Connection error: ${msg}`);
            callbacks.onLog({ level: 'error', message: `Error: ${msg}` });
            this.connected = false;
            callbacks.onStateChange('error');
          },
          onclose: (event: unknown) => {
            this.connected = false;
            const reason = event && typeof event === 'object' && 'reason' in event
              ? (event as CloseEvent).reason : '';
            callbacks.onLog({ level: 'system', message: `Session closed. ${reason}` });
            callbacks.onStateChange('idle');
          },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      callbacks.onError(`Failed to connect: ${msg}`);
      callbacks.onLog({ level: 'error', message: `Connect failed: ${msg}` });
      callbacks.onStateChange('error');
      throw err;
    }
  }

  sendAudio(base64: string): void {
    if (!this.session || !this.connected) return;
    try {
      this.session.sendRealtimeInput({
        audio: { data: base64, mimeType: 'audio/pcm;rate=16000' },
      });
    } catch {}
  }

  async disconnect(): Promise<void> {
    if (this.session) { try { this.session.close(); } catch {} this.session = null; }
    this.connected = false;
    this.callbacks?.onStateChange('idle');
  }

  private handleMessage(message: unknown): void {
    if (!message || typeof message !== 'object') return;
    const msg = message as Record<string, unknown>;
    if (msg.setupComplete) { this.callbacks?.onLog({ level: 'system', message: 'Setup complete.' }); return; }
    if (msg.toolCall)      { this.handleToolCall(msg.toolCall as Record<string, unknown>); return; }
    if (msg.serverContent) { this.handleServerContent(msg.serverContent as Record<string, unknown>); return; }
  }

  private handleServerContent(content: Record<string, unknown>): void {
    if (content.interrupted) {
      this.callbacks?.onInterrupt();
      this.callbacks?.onLog({ level: 'audio', message: '⚡ Interrupted.' });
      this.callbacks?.onStateChange('listening');
      return;
    }
    const modelTurn = content.modelTurn as Record<string, unknown> | undefined;
    if (modelTurn?.parts) {
      const parts = modelTurn.parts as Array<Record<string, unknown>>;
      let hasAudio = false;
      for (const part of parts) {
        if (part.inlineData) {
          const b64 = (part.inlineData as Record<string, unknown>).data as string | undefined;
          if (b64) { this.callbacks?.onAudioChunk(b64); hasAudio = true; }
        }
        if (part.text) this.callbacks?.onLog({ level: 'info', message: `Zoya: ${part.text}` });
      }
      if (hasAudio) this.callbacks?.onStateChange('speaking');
    }
    if (content.turnComplete) {
      this.callbacks?.onTurnComplete();
      this.callbacks?.onLog({ level: 'audio', message: '✓ Turn complete.' });
      this.callbacks?.onStateChange('listening');
    }
  }

  private async handleToolCall(toolCall: Record<string, unknown>): Promise<void> {
    const rawCalls = toolCall.functionCalls as Array<Record<string, unknown>> | undefined;
    if (!rawCalls?.length) return;

    const calls: FunctionCall[] = rawCalls.map(c => ({
      id: String(c.id ?? ''), name: String(c.name ?? ''),
      args: (c.args ?? {}) as Record<string, unknown>,
    }));

    this.callbacks?.onToolCall(calls);
    this.callbacks?.onLog({ level: 'tool', message: `Tool: ${calls.map(c => c.name).join(', ')}`, data: calls });

    const responses = await Promise.all(calls.map(async call => {
      const result = await executeTool(call.name, call.args);
      this.callbacks?.onLog({ level: 'tool', message: `${call.name}: ${result.output}`, data: result });
      return { id: call.id, name: call.name, response: { output: result.output, success: result.success } };
    }));

    try { this.session?.sendToolResponse({ functionResponses: responses }); }
    catch (err) { this.callbacks?.onLog({ level: 'error', message: `Tool response failed: ${String(err)}` }); }
  }
}
