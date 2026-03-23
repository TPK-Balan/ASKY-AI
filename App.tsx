import { useState, useEffect, useRef, MouseEvent } from 'react';
import { GoogleGenAI } from "@google/genai";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  Send, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Trash2, 
  Languages, 
  History,
  Bot,
  User,
  Loader2,
  ChevronLeft,
  Menu,
  Sun,
  Moon,
  Copy,
  Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Types
interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  lastUpdated: number;
}

export default function App() {
  // State
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Refs
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);

  // Initialize AI
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  // Load data from localStorage
  useEffect(() => {
    const savedSessions = localStorage.getItem('asky_sessions');
    if (savedSessions) {
      const parsed = JSON.parse(savedSessions);
      setSessions(parsed);
      if (parsed.length > 0) {
        setCurrentSessionId(parsed[0].id);
        setMessages(parsed[0].messages);
      }
    }

    const savedTheme = localStorage.getItem('asky_theme') as 'dark' | 'light';
    if (savedTheme) {
      setTheme(savedTheme);
    }
    
    // Initialize Speech Recognition
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      
      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = () => {
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }

    // Initialize Speech Synthesis
    synthRef.current = window.speechSynthesis;

    return () => {
      if (synthRef.current) synthRef.current.cancel();
    };
  }, []);

  // Save to localStorage whenever sessions change
  useEffect(() => {
    if (sessions.length > 0) {
      localStorage.setItem('asky_sessions', JSON.stringify(sessions));
    }
  }, [sessions]);

  // Save theme to localStorage
  useEffect(() => {
    localStorage.setItem('asky_theme', theme);
  }, [theme]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  // Handlers
  const createNewSession = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: language === 'en' ? 'New Chat' : 'புதிய அரட்டை',
      messages: [],
      lastUpdated: Date.now()
    };
    setSessions([newSession, ...sessions]);
    setCurrentSessionId(newSession.id);
    setMessages([]);
    setSidebarOpen(false);
  };

  const selectSession = (id: string) => {
    const session = sessions.find(s => s.id === id);
    if (session) {
      setCurrentSessionId(id);
      setMessages(session.messages);
      setSidebarOpen(false);
    }
  };

  const deleteSession = (e: MouseEvent, id: string) => {
    e.stopPropagation();
    const updatedSessions = sessions.filter(s => s.id !== id);
    setSessions(updatedSessions);
    if (currentSessionId === id) {
      if (updatedSessions.length > 0) {
        selectSession(updatedSessions[0].id);
      } else {
        setCurrentSessionId(null);
        setMessages([]);
      }
    }
    if (updatedSessions.length === 0) {
      localStorage.removeItem('asky_sessions');
    }
  };

  const clearCurrentChat = () => {
    setMessages([]);
    if (currentSessionId) {
      setSessions(sessions.map(s => 
        s.id === currentSessionId ? { ...s, messages: [], lastUpdated: Date.now() } : s
      ));
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isTyping) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: Date.now()
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setIsTyping(true);

    // Update session title if it's the first message
    let updatedSessions = [...sessions];
    let sessionId = currentSessionId;

    if (!sessionId) {
      const newSession: ChatSession = {
        id: Date.now().toString(),
        title: input.slice(0, 30) + (input.length > 30 ? '...' : ''),
        messages: newMessages,
        lastUpdated: Date.now()
      };
      updatedSessions = [newSession, ...sessions];
      setSessions(updatedSessions);
      setCurrentSessionId(newSession.id);
      sessionId = newSession.id;
    } else {
      updatedSessions = sessions.map(s => {
        if (s.id === sessionId) {
          return {
            ...s,
            messages: newMessages,
            title: s.messages.length === 0 ? input.slice(0, 30) + (input.length > 30 ? '...' : '') : s.title,
            lastUpdated: Date.now()
          };
        }
        return s;
      });
      setSessions(updatedSessions);
    }

    try {
      const result = await ai.models.generateContentStream({
        model: "gemini-3-flash-preview",
        contents: newMessages.map(m => ({
          role: m.role,
          parts: [{ text: m.text }]
        })),
        config: {
          systemInstruction: language === 'en' 
            ? "You are Asky, a helpful and friendly AI assistant. Use Markdown for formatting (bold, lists, code blocks). Keep responses structured and clear."
            : "நீங்கள் அஸ்கி, ஒரு பயனுள்ள மற்றும் நட்பு ரீதியான AI உதவியாளர். வடிவமைப்பிற்கு Markdown ஐப் பயன்படுத்தவும் (தடித்த, பட்டியல்கள், குறியீடு தொகுதிகள்). பதில்களை கட்டமைக்கப்பட்டதாகவும் தெளிவாகவும் வைத்திருங்கள்."
        }
      });

      const aiMessageId = (Date.now() + 1).toString();
      let fullText = '';
      
      // Add placeholder message for streaming
      const initialAiMessage: Message = {
        id: aiMessageId,
        role: 'model',
        text: '',
        timestamp: Date.now()
      };
      
      setMessages(prev => [...prev, initialAiMessage]);

      for await (const chunk of result) {
        const chunkText = chunk.text;
        fullText += chunkText;
        
        setMessages(prev => prev.map(m => 
          m.id === aiMessageId ? { ...m, text: fullText } : m
        ));
      }

      // Final update to sessions
      const finalMessages: Message[] = [...newMessages, { id: aiMessageId, role: 'model', text: fullText, timestamp: Date.now() }];
      setSessions(prev => prev.map(s => 
        s.id === sessionId ? { ...s, messages: finalMessages, lastUpdated: Date.now() } : s
      ));

    } catch (error) {
      console.error("AI Error:", error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: language === 'en' ? "Sorry, I encountered an error. Please check your connection." : "மன்னிக்கவும், எனக்கு ஒரு பிழை ஏற்பட்டது. உங்கள் இணைப்பைப் சரிபார்க்கவும்.",
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  const speak = (text: string) => {
    if (!synthRef.current) return;
    
    if (isSpeaking) {
      synthRef.current.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'en' ? 'en-US' : 'ta-IN';
    utterance.onend = () => setIsSpeaking(false);
    setIsSpeaking(true);
    synthRef.current.speak(utterance);
  };

  const toggleLanguage = () => {
    setLanguage(prev => prev === 'en' ? 'ta' : 'en');
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  // Theme-based classes
  const isDark = theme === 'dark';
  const bgMain = isDark ? 'bg-[#0a0a0a]' : 'bg-[#f8f9fa]';
  const bgSidebar = isDark ? 'bg-[#141414]' : 'bg-white';
  const bgCard = isDark ? 'bg-[#1a1a1a]' : 'bg-white';
  const textPrimary = isDark ? 'text-white' : 'text-gray-900';
  const textSecondary = isDark ? 'text-white/40' : 'text-gray-500';
  const borderColor = isDark ? 'border-white/10' : 'border-gray-200';
  const hoverBg = isDark ? 'hover:bg-white/5' : 'hover:bg-gray-100';
  const activeBg = isDark ? 'bg-white/10' : 'bg-gray-100';

  return (
    <div className={`flex h-screen ${bgMain} ${textPrimary} font-sans overflow-hidden transition-colors duration-300`}>
      {/* Sidebar - History */}
      <AnimatePresence mode="wait">
        {sidebarOpen && (
          <motion.aside
            initial={{ x: -300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -300, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className={`fixed md:relative z-50 w-72 h-full ${bgSidebar} border-r ${borderColor} flex flex-col shadow-2xl transition-colors duration-300`}
          >
            <div className={`p-4 flex items-center justify-between border-b ${borderColor}`}>
              <div className="flex items-center gap-2 font-bold text-xl tracking-tight">
                <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
                  <Bot size={20} className="text-black" />
                </div>
                Asky
              </div>
              <button 
                onClick={() => setSidebarOpen(false)}
                className={`p-2 ${hoverBg} rounded-full ${textSecondary} hover:${textPrimary} transition-colors`}
              >
                <ChevronLeft size={20} />
              </button>
            </div>

            <div className="p-4">
              <button
                onClick={createNewSession}
                className={`w-full py-3 px-4 ${hoverBg} border ${borderColor} rounded-xl flex items-center justify-center gap-2 transition-all font-medium`}
              >
                <span className="text-lg">+</span>
                {language === 'en' ? 'New Chat' : 'புதிய அரட்டை'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2 space-y-1 custom-scrollbar">
              <div className={`px-3 py-2 text-xs font-semibold ${textSecondary} uppercase tracking-wider flex items-center gap-2`}>
                <History size={12} />
                {language === 'en' ? 'Recent' : 'சமீபத்திய'}
              </div>
              {sessions.map((session) => (
                <div
                  key={session.id}
                  onClick={() => selectSession(session.id)}
                  className={`group relative flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all ${
                    currentSessionId === session.id ? activeBg : hoverBg
                  }`}
                >
                  <div className={`w-2 h-2 rounded-full ${currentSessionId === session.id ? 'bg-orange-500' : isDark ? 'bg-white/20' : 'bg-gray-300'}`} />
                  <div className="flex-1 truncate text-sm font-medium">
                    {session.title}
                  </div>
                  <button
                    onClick={(e) => deleteSession(e, session.id)}
                    className={`opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-500/20 hover:text-red-400 rounded-md transition-all`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            <div className={`p-4 border-t ${borderColor} ${isDark ? 'bg-[#1a1a1a]' : 'bg-gray-50'}`}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-orange-500 to-yellow-500 flex items-center justify-center font-bold text-black">
                  U
                </div>
                <div className="flex-1 overflow-hidden">
                  <div className="text-sm font-semibold truncate">User</div>
                  <div className={`text-xs ${textSecondary} truncate`}>tpkbalan@gmail.com</div>
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col relative min-w-0">
        {/* Header */}
        <header className={`h-16 border-b ${borderColor} flex items-center justify-between px-4 md:px-8 ${isDark ? 'bg-[#0a0a0a]/80' : 'bg-white/80'} backdrop-blur-md sticky top-0 z-40 transition-colors duration-300`}>
          <div className="flex items-center gap-4">
            {!sidebarOpen && (
              <button 
                onClick={() => setSidebarOpen(true)}
                className={`p-2 ${hoverBg} rounded-full ${textSecondary} hover:${textPrimary} transition-colors`}
              >
                <Menu size={20} />
              </button>
            )}
            <h1 className="text-xl font-bold tracking-tight md:block hidden">Asky AI</h1>
            <div className="md:hidden flex items-center gap-2 font-bold text-lg">
              <Bot size={18} className="text-orange-500" />
              Asky
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className={`p-2 ${hoverBg} rounded-full ${textSecondary} hover:${textPrimary} transition-all border ${borderColor}`}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              onClick={toggleLanguage}
              className={`flex items-center gap-2 px-3 py-1.5 ${hoverBg} rounded-full text-xs font-medium transition-all border ${borderColor}`}
            >
              <Languages size={14} />
              {language === 'en' ? 'English' : 'தமிழ்'}
            </button>
            <button
              onClick={clearCurrentChat}
              className={`p-2 hover:bg-red-500/10 hover:text-red-400 rounded-full transition-all ${textSecondary}`}
              title={language === 'en' ? 'Clear Chat' : 'அரட்டையை அழி'}
            >
              <Trash2 size={18} />
            </button>
          </div>
        </header>

        {/* Messages Container */}
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 custom-scrollbar"
        >
          {messages.length === 0 && !isTyping && (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 max-w-md mx-auto">
              <div className="w-20 h-20 bg-orange-500/10 rounded-3xl flex items-center justify-center animate-pulse">
                <Bot size={40} className="text-orange-500" />
              </div>
              <div>
                <h2 className="text-2xl font-bold mb-2">
                  {language === 'en' ? 'How can I help you today?' : 'இன்று நான் உங்களுக்கு எப்படி உதவ முடியும்?'}
                </h2>
                <p className={`${textSecondary} text-sm leading-relaxed`}>
                  {language === 'en' 
                    ? 'Asky is your intelligent companion for creative writing, coding, or just a friendly chat.' 
                    : 'அஸ்கி என்பது ஆக்கபூர்வமான எழுத்து, குறியீட்டு முறை அல்லது நட்பு ரீதியான அரட்டைக்கான உங்கள் அறிவார்ந்த துணை.'}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
                {[
                  language === 'en' ? 'Write a poem about space' : 'விண்வெளி பற்றி ஒரு கவிதை எழுதுங்கள்',
                  language === 'en' ? 'Explain quantum physics' : 'குவாண்டம் இயற்பியலை விளக்குங்கள்',
                  language === 'en' ? 'Healthy breakfast ideas' : 'ஆரோக்கியமான காலை உணவு யோசனைகள்',
                  language === 'en' ? 'How to learn Tamil?' : 'தமிழ் கற்பது எப்படி?'
                ].map((suggestion, i) => (
                  <button
                    key={i}
                    onClick={() => setInput(suggestion)}
                    className={`p-3 text-xs ${hoverBg} border ${borderColor} rounded-xl text-left transition-all`}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex gap-3 max-w-[85%] md:max-w-[70%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center ${
                    msg.role === 'user' ? 'bg-orange-500 text-black' : `${isDark ? 'bg-white/10' : 'bg-gray-200'} ${textPrimary}`
                  }`}>
                    {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                  </div>
                  <div className="space-y-2">
                    <div className={`p-4 rounded-2xl text-sm leading-relaxed shadow-lg ${
                      msg.role === 'user' 
                        ? 'bg-orange-500 text-black font-medium rounded-tr-none' 
                        : `${bgCard} border ${borderColor} rounded-tl-none`
                    }`}>
                      {msg.role === 'user' ? (
                        msg.text
                      ) : (
                        <div className="markdown-body">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.text || '...'}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>
                    {msg.role === 'model' && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => speak(msg.text)}
                          className={`p-1.5 rounded-full transition-all ${isSpeaking ? 'text-orange-500 bg-orange-500/10' : `${textSecondary} hover:${hoverBg}`}`}
                          title={language === 'en' ? 'Speak' : 'பேசு'}
                        >
                          {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
                        </button>
                        <button
                          onClick={() => copyToClipboard(msg.text, msg.id)}
                          className={`p-1.5 rounded-full transition-all ${copiedId === msg.id ? 'text-green-500 bg-green-500/10' : `${textSecondary} hover:${hoverBg}`}`}
                          title={language === 'en' ? 'Copy' : 'நகலெடு'}
                        >
                          {copiedId === msg.id ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {isTyping && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex justify-start"
            >
              <div className={`flex gap-3 items-center ${bgCard} border ${borderColor} p-4 rounded-2xl rounded-tl-none`}>
                <Loader2 size={16} className="animate-spin text-orange-500" />
                <span className={`text-xs ${textSecondary} font-medium italic`}>
                  {language === 'en' ? 'Asky is thinking...' : 'அஸ்கி யோசிக்கிறார்...'}
                </span>
              </div>
            </motion.div>
          )}
        </div>

        {/* Input Area */}
        <div className={`p-4 md:p-8 bg-gradient-to-t from-${isDark ? '[#0a0a0a]' : 'white'} via-${isDark ? '[#0a0a0a]' : 'white'} to-transparent transition-colors duration-300`}>
          <div className="max-w-4xl mx-auto relative">
            <div className={`relative flex items-end gap-2 ${bgSidebar} border ${borderColor} rounded-2xl p-2 focus-within:border-orange-500/50 transition-all shadow-2xl`}>
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={language === 'en' ? "Ask Asky anything..." : "அஸ்கியிடம் எதையும் கேளுங்கள்..."}
                className={`flex-1 bg-transparent border-none focus:ring-0 text-sm py-3 px-4 resize-none max-h-32 custom-scrollbar ${textPrimary}`}
              />
              <div className="flex items-center gap-1 pb-1 pr-1">
                <button
                  onClick={toggleVoiceInput}
                  className={`p-2.5 rounded-xl transition-all ${
                    isListening 
                      ? 'bg-red-500 text-white animate-pulse' 
                      : `hover:${hoverBg} ${textSecondary}`
                  }`}
                  title={language === 'en' ? 'Voice Input' : 'குரல் உள்ளீடு'}
                >
                  {isListening ? <MicOff size={20} /> : <Mic size={20} />}
                </button>
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || isTyping}
                  className={`p-2.5 rounded-xl transition-all ${
                    !input.trim() || isTyping
                      ? `${isDark ? 'text-white/20' : 'text-gray-300'} cursor-not-allowed`
                      : 'bg-orange-500 text-black hover:bg-orange-400'
                  }`}
                >
                  <Send size={20} />
                </button>
              </div>
            </div>
            <p className={`text-[10px] text-center mt-3 ${textSecondary} uppercase tracking-widest font-medium`}>
              {language === 'en' ? 'Powered by Kavi• ' : 'Kavi AI மூலம் இயக்கப்படுகிறது • '}
            </p>
          </div>
        </div>
      </main>

      <style>{`
        .markdown-body {
          font-family: inherit;
        }
        .markdown-body p {
          margin-bottom: 0.75rem;
        }
        .markdown-body p:last-child {
          margin-bottom: 0;
        }
        .markdown-body ul, .markdown-body ol {
          margin-bottom: 0.75rem;
          padding-left: 1.25rem;
        }
        .markdown-body li {
          margin-bottom: 0.25rem;
        }
        .markdown-body code {
          background: ${isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)'};
          padding: 0.2rem 0.4rem;
          border-radius: 0.25rem;
          font-family: monospace;
        }
        .markdown-body pre {
          background: ${isDark ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 0, 0, 0.05)'};
          padding: 1rem;
          border-radius: 0.5rem;
          overflow-x: auto;
          margin-bottom: 0.75rem;
        }
        .markdown-body pre code {
          background: transparent;
          padding: 0;
        }
        .markdown-body h1, .markdown-body h2, .markdown-body h3 {
          font-weight: bold;
          margin-top: 1rem;
          margin-bottom: 0.5rem;
        }
        .markdown-body h1 { font-size: 1.25rem; }
        .markdown-body h2 { font-size: 1.1rem; }
        .markdown-body h3 { font-size: 1rem; }
        .markdown-body a {
          color: #f97316;
          text-decoration: underline;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: ${isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)'};
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: ${isDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.2)'};
        }
        textarea {
          outline: none;
        }
      `}</style>
    </div>
  );
}
