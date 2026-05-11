import type { ToolResult } from './types';

// ─── Torch state ──────────────────────────────────────────────────────────────
let torchStream: MediaStream | null = null;
let torchOn = false;

// ─── UI callback ─────────────────────────────────────────────────────────────
type UIActionCallback = (action: string) => void;
let _uiCb: UIActionCallback | null = null;
export function registerUIActionCallback(cb: UIActionCallback) { _uiCb = cb; }

// ─── Contacts Manager (localStorage) ─────────────────────────────────────────
const CONTACTS_KEY = 'zoya_contacts';

function loadContacts(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CONTACTS_KEY) || '{}');
  } catch { return {}; }
}

function saveContacts(contacts: Record<string, string>) {
  localStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
}

// ─── App URLs ─────────────────────────────────────────────────────────────────
const APP_URLS: Record<string, string> = {
  youtube:   'https://m.youtube.com',
  whatsapp:  'https://web.whatsapp.com',
  instagram: 'https://www.instagram.com',
  chrome:    'https://www.google.com',
  google:    'https://www.google.com',
  maps:      'https://maps.google.com',
  gmail:     'https://mail.google.com',
  twitter:   'https://twitter.com',
  facebook:  'https://m.facebook.com',
  spotify:   'https://open.spotify.com',
  netflix:   'https://www.netflix.com',
  telegram:  'https://web.telegram.org',
  snapchat:  'https://www.snapchat.com',
  reddit:    'https://www.reddit.com',
  linkedin:  'https://www.linkedin.com',
};

// ─── Tool Declarations ────────────────────────────────────────────────────────
export const TOOL_DECLARATIONS = [

  // ── WhatsApp Tools ────────────────────────────────────────────────────────
  {
    name: 'lookupContact',
    description: `Finds a saved contact by name from Zoya's contacts book. 
    Call this FIRST when user wants to send WhatsApp to someone by name (e.g. "Rahul ko", "Mama ko", "bhai ko").
    Returns phone number if found, or "NOT_FOUND" if not saved yet.`,
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Contact name to search for (case-insensitive).' },
      },
      required: ['name'],
    },
  },
  {
    name: 'saveContact',
    description: `Saves a new contact name + phone number to Zoya's contacts book.
    Call this when user gives a phone number for a new contact.
    Always clean the phone number (remove spaces, dashes).`,
    parameters: {
      type: 'object',
      properties: {
        name:  { type: 'string', description: 'Contact name to save.' },
        phone: { type: 'string', description: 'Phone number with country code, e.g. +919876543210.' },
      },
      required: ['name', 'phone'],
    },
  },
  {
    name: 'listContacts',
    description: `Returns all saved contacts in Zoya's contacts book.
    Call when user asks "mere contacts dikhao" or "saved numbers kya hain".`,
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'deleteContact',
    description: 'Deletes a contact from the contacts book.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Contact name to delete.' },
      },
      required: ['name'],
    },
  },
  {
    name: 'openWhatsAppChat',
    description: `Opens WhatsApp directly on a specific contact's chat box.
    Call this AFTER you have the phone number (from lookupContact or user said directly).
    This opens the chat window — DO NOT pre-fill any message here.
    After calling this, ask the user what message to send.`,
    parameters: {
      type: 'object',
      properties: {
        phone:        { type: 'string', description: 'Phone number with country code e.g. +919876543210.' },
        contactName:  { type: 'string', description: 'Contact name for voice confirmation.' },
      },
      required: ['phone', 'contactName'],
    },
  },
  {
    name: 'sendWhatsAppMessage',
    description: `Opens WhatsApp chat and PRE-FILLS the message text so user just taps Send.
    Call this after you know BOTH: who to send to (phone number) AND what message to send.
    This is the FINAL step of the WhatsApp flow.`,
    parameters: {
      type: 'object',
      properties: {
        phone:       { type: 'string', description: 'Phone number with country code.' },
        message:     { type: 'string', description: 'The exact message text to pre-fill.' },
        contactName: { type: 'string', description: 'Name of contact, for voice confirmation.' },
      },
      required: ['phone', 'message', 'contactName'],
    },
  },

  // ── Call Tools ────────────────────────────────────────────────────────────
  {
    name: 'makeCall',
    description: 'Opens phone dialer to call a number. Use "kisi ko call karo" commands.',
    parameters: {
      type: 'object',
      properties: {
        phone: { type: 'string', description: 'Phone number to call.' },
        name:  { type: 'string', description: 'Contact name.' },
      },
      required: ['phone'],
    },
  },
  {
    name: 'lookupContactAndCall',
    description: `Looks up contact by name then dials. Use when user says "Rahul ko call karo".
    This combines lookup + call in one step.`,
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Contact name to call.' },
      },
      required: ['name'],
    },
  },

  // ── App / Web Tools ───────────────────────────────────────────────────────
  {
    name: 'openApp',
    description: 'Opens YouTube, WhatsApp, Instagram, Chrome, Maps, Gmail, Facebook, Spotify etc.',
    parameters: {
      type: 'object',
      properties: {
        app: {
          type: 'string',
          enum: ['youtube','whatsapp','instagram','chrome','google','maps','gmail',
                 'twitter','facebook','spotify','netflix','telegram','snapchat','reddit','linkedin'],
        },
      },
      required: ['app'],
    },
  },
  {
    name: 'searchYouTube',
    description: 'Searches YouTube for a video or song.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'openWebsite',
    description: 'Opens any website URL.',
    parameters: {
      type: 'object',
      properties: {
        url:   { type: 'string', description: 'Full URL with https://.' },
        label: { type: 'string', description: 'Site name.' },
      },
      required: ['url'],
    },
  },
  {
    name: 'searchWeb',
    description: 'Google search.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'searchInstagram',
    description: 'Search Instagram profile or hashtag.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        type:  { type: 'string', enum: ['profile','hashtag'] },
      },
      required: ['query'],
    },
  },
  {
    name: 'controlTorch',
    description: 'Turn phone flashlight on or off.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['on','off','toggle'] },
      },
      required: ['action'],
    },
  },
  {
    name: 'getDateTime',
    description: 'Returns current date and time.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'setReminder',
    description: 'Sets a reminder after N minutes.',
    parameters: {
      type: 'object',
      properties: {
        message: { type: 'string' },
        minutes: { type: 'number' },
      },
      required: ['message','minutes'],
    },
  },
  {
    name: 'getWeather',
    description: 'Opens weather for a city.',
    parameters: {
      type: 'object',
      properties: {
        location: { type: 'string' },
      },
      required: ['location'],
    },
  },
  {
    name: 'playMusic',
    description: 'Search music on YouTube Music or Spotify.',
    parameters: {
      type: 'object',
      properties: {
        query:    { type: 'string' },
        platform: { type: 'string', enum: ['youtube','spotify'] },
      },
      required: ['query'],
    },
  },
  {
    name: 'termuxCommand',
    description: 'Run shell command in Termux via companion server on port 7070.',
    parameters: {
      type: 'object',
      properties: {
        command:     { type: 'string' },
        description: { type: 'string' },
      },
      required: ['command','description'],
    },
  },
  {
    name: 'controlZoyaUI',
    description: 'Control Zoya UI: mute/unmute/showDebug/hideDebug.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['mute','unmute','showDebug','hideDebug'] },
      },
      required: ['action'],
    },
  },
];

// ─── Executors ────────────────────────────────────────────────────────────────
export async function executeTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  try {
    switch (name) {

      // ── Contact Management ───────────────────────────────────────────────

      case 'lookupContact': {
        const search  = String(args.name ?? '').toLowerCase().trim();
        const contacts = loadContacts();
        // Exact match first
        const exactKey = Object.keys(contacts).find(k => k.toLowerCase() === search);
        if (exactKey) {
          return { success: true, output: `FOUND: ${exactKey} = ${contacts[exactKey]}`, data: { name: exactKey, phone: contacts[exactKey] } };
        }
        // Partial match
        const partialKey = Object.keys(contacts).find(k => k.toLowerCase().includes(search) || search.includes(k.toLowerCase()));
        if (partialKey) {
          return { success: true, output: `FOUND: ${partialKey} = ${contacts[partialKey]}`, data: { name: partialKey, phone: contacts[partialKey] } };
        }
        return { success: false, output: `NOT_FOUND: "${args.name}" contacts mein nahi hai.` };
      }

      case 'saveContact': {
        const name  = String(args.name ?? '').trim();
        const phone = String(args.phone ?? '').replace(/[\s\-().]/g, '');
        if (!name || !phone) return { success: false, output: 'Name aur phone dono chahiye.' };
        const contacts = loadContacts();
        contacts[name] = phone;
        saveContacts(contacts);
        return { success: true, output: `✅ "${name}" (${phone}) contacts mein save ho gaya!` };
      }

      case 'listContacts': {
        const contacts = loadContacts();
        const keys = Object.keys(contacts);
        if (keys.length === 0) return { success: true, output: 'Abhi koi contact save nahi hai. Kisi ko message karo, main number save kar lunga.' };
        const list = keys.map(k => `${k}: ${contacts[k]}`).join(', ');
        return { success: true, output: `Saved contacts: ${list}`, data: contacts };
      }

      case 'deleteContact': {
        const name = String(args.name ?? '').trim();
        const contacts = loadContacts();
        const key = Object.keys(contacts).find(k => k.toLowerCase() === name.toLowerCase());
        if (!key) return { success: false, output: `"${name}" contacts mein nahi mila.` };
        delete contacts[key];
        saveContacts(contacts);
        return { success: true, output: `"${key}" delete ho gaya.` };
      }

      // ── WhatsApp Flow ────────────────────────────────────────────────────

      case 'openWhatsAppChat': {
        const phone = String(args.phone ?? '').replace(/[\s\-().]/g, '');
        const name  = String(args.contactName ?? phone);
        // Opens WhatsApp chat without pre-filled message
        window.open(`https://wa.me/${phone}`, '_blank', 'noopener,noreferrer');
        return { success: true, output: `${name} ka WhatsApp chat khul gaya. Ab bolo kya message bhejun?` };
      }

      case 'sendWhatsAppMessage': {
        const phone   = String(args.phone ?? '').replace(/[\s\-().]/g, '');
        const message = String(args.message ?? '');
        const name    = String(args.contactName ?? phone);
        if (!phone) return { success: false, output: 'Phone number missing.' };
        if (!message) return { success: false, output: 'Message missing.' };
        const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        return { success: true, output: `✅ ${name} ko WhatsApp message bhej diya: "${message}"` };
      }

      // ── Call ─────────────────────────────────────────────────────────────

      case 'makeCall': {
        const phone = String(args.phone ?? '').replace(/\s/g, '');
        const name  = String(args.name ?? phone);
        window.location.href = `tel:${phone}`;
        return { success: true, output: `📞 ${name} ko call kar raha hoon...` };
      }

      case 'lookupContactAndCall': {
        const search   = String(args.name ?? '').toLowerCase().trim();
        const contacts = loadContacts();
        const key = Object.keys(contacts).find(k =>
          k.toLowerCase() === search || k.toLowerCase().includes(search)
        );
        if (key) {
          window.location.href = `tel:${contacts[key]}`;
          return { success: true, output: `📞 ${key} ko call kar raha hoon...` };
        }
        return { success: false, output: `"${args.name}" contacts mein nahi hai. Pehle number batao, main save kar lunga phir call karta hoon.` };
      }

      // ── Apps & Web ───────────────────────────────────────────────────────

      case 'openApp': {
        const app = String(args.app ?? '').toLowerCase();
        const url = APP_URLS[app];
        if (!url) return { success: false, output: `Unknown app: ${app}` };
        window.open(url, '_blank', 'noopener,noreferrer');
        return { success: true, output: `${app} khul gaya!` };
      }

      case 'searchYouTube': {
        window.open(`https://m.youtube.com/results?search_query=${encodeURIComponent(String(args.query ?? ''))}`, '_blank', 'noopener,noreferrer');
        return { success: true, output: `YouTube mein "${args.query}" search kiya.` };
      }

      case 'openWebsite': {
        const url = String(args.url ?? '');
        window.open(url.startsWith('http') ? url : `https://${url}`, '_blank', 'noopener,noreferrer');
        return { success: true, output: `Website khul gayi: ${args.label || url}` };
      }

      case 'searchWeb': {
        window.open(`https://www.google.com/search?q=${encodeURIComponent(String(args.query ?? ''))}`, '_blank', 'noopener,noreferrer');
        return { success: true, output: `Google mein "${args.query}" search kiya.` };
      }

      case 'searchInstagram': {
        const q    = String(args.query ?? '');
        const type = String(args.type ?? 'profile');
        const url  = type === 'hashtag'
          ? `https://www.instagram.com/explore/tags/${encodeURIComponent(q)}/`
          : `https://www.instagram.com/${encodeURIComponent(q)}/`;
        window.open(url, '_blank', 'noopener,noreferrer');
        return { success: true, output: `Instagram ${type} "${q}" khul gaya.` };
      }

      case 'controlTorch': {
        const action  = String(args.action ?? 'toggle');
        const desired = action === 'toggle' ? !torchOn : action === 'on';
        if (desired) {
          try {
            torchStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            const track = torchStream.getVideoTracks()[0];
            // @ts-ignore
            await track.applyConstraints({ advanced: [{ torch: true }] });
            torchOn = true;
            return { success: true, output: '🔦 Torch ON!' };
          } catch (e) {
            return { success: false, output: `Torch error: ${e}` };
          }
        } else {
          if (torchStream) { torchStream.getTracks().forEach(t => t.stop()); torchStream = null; }
          torchOn = false;
          return { success: true, output: '🔦 Torch OFF.' };
        }
      }

      case 'getDateTime': {
        const now = new Date();
        return {
          success: true,
          output: `${now.toLocaleDateString('en-IN', { weekday:'long', year:'numeric', month:'long', day:'numeric' })}, ${now.toLocaleTimeString('en-IN')} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`,
        };
      }

      case 'setReminder': {
        const msg = String(args.message ?? 'Reminder!');
        const min = Number(args.minutes ?? 1);
        setTimeout(() => window.alert(`⏰ ZOYA REMINDER:\n${msg}`), min * 60000);
        return { success: true, output: `⏰ Reminder set: "${msg}" — ${min} minute mein.` };
      }

      case 'getWeather': {
        const loc = String(args.location ?? 'current');
        const url = loc.toLowerCase() === 'current' ? 'https://wttr.in/?format=3' : `https://wttr.in/${encodeURIComponent(loc)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        return { success: true, output: `${loc} ka mausam khul gaya.` };
      }

      case 'playMusic': {
        const q  = String(args.query ?? '');
        const pl = String(args.platform ?? 'youtube');
        const url = pl === 'spotify'
          ? `https://open.spotify.com/search/${encodeURIComponent(q)}`
          : `https://music.youtube.com/search?q=${encodeURIComponent(q)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        return { success: true, output: `${pl} mein "${q}" search kiya.` };
      }

      case 'termuxCommand': {
        const cmd = String(args.command ?? '');
        try {
          const res  = await fetch('http://localhost:7070/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ command: cmd }),
            signal: AbortSignal.timeout(15000),
          });
          const data = await res.json() as { stdout?: string; stderr?: string; code?: number };
          return { success: data.code === 0, output: [data.stdout, data.stderr].filter(Boolean).join('\n').trim() || 'Command complete.' };
        } catch {
          return { success: false, output: 'Termux companion server offline. Run: node ~/zoya/termux-server.js' };
        }
      }

      case 'controlZoyaUI': {
        _uiCb?.(String(args.action ?? ''));
        return { success: true, output: `UI: ${args.action}` };
      }

      default:
        return { success: false, output: `Unknown tool: ${name}` };
    }
  } catch (err) {
    return { success: false, output: `Tool error: ${String(err)}` };
  }
}
