"use client";
import React, { useState, useEffect, useCallback } from "react";
import axios from 'axios';

// --- CONFIGURATION ---
// IMPORTANT: You will paste your final API Gateway URL here later.
const API_BASE_URL = 'https://9ho3nbjt04.execute-api.ap-south-1.amazonaws.com/'; 

// --- TypeScript Interfaces ---
interface Habit {
  habitId: string;
  userId: string;
  title: string;
  description: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  createdAt: string;
  completedDates: string[];
  streak: number;
}

interface UserProfile {
  userId: string;
  name: string;
  email: string;
}

// --- Component Prop Types ---
interface DashboardProps {
    onLogout: () => void;
}

interface LandingPageProps {
    onLoginSuccess: () => void;
}

interface CreateHabitModalProps {
    onClose: () => void;
    onHabitCreated: (newHabit: Habit) => void;
}

interface HabitListProps {
    habits: Habit[];
    onHabitDeleted: (habitId: string) => void;
}

// --- API Client Setup ---
const api = axios.create({ baseURL: API_BASE_URL });

api.interceptors.request.use(config => {
    if (typeof window !== 'undefined') {
        const token = localStorage.getItem('authToken');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
    }
    return config;
});

// --- Main App Component ---
export default function Home() {
    const [isLoggedIn, setIsLoggedIn] = useState(false);

    useEffect(() => {
        const token = localStorage.getItem('authToken');
        if (token) {
            setIsLoggedIn(true);
        }
    }, []);
    
    const handleLogout = () => {
        localStorage.removeItem('authToken');
        setIsLoggedIn(false);
    };

    return (
        <div>
            {isLoggedIn ? (
                <Dashboard onLogout={handleLogout} />
            ) : (
                <LandingPage onLoginSuccess={() => setIsLoggedIn(true)} />
            )}
        </div>
    );
}

// --- Dashboard Component ---
const Dashboard = ({ onLogout }: DashboardProps) => {
    const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
    const [habits, setHabits] = useState<Habit[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    
    const fetchProfileAndHabits = useCallback(async () => {
        setIsLoading(true);
        try {
            const response = await api.get<{ user: UserProfile; habits: Habit[] }>('/profile');
            setUserProfile(response.data.user);
            setHabits(response.data.habits || []);
        } catch (error) {
            console.error("Error fetching data:", error);
            if (axios.isAxiosError(error) && error.response?.status === 401) {
                onLogout();
            }
        } finally {
            setIsLoading(false);
        }
    }, [onLogout]);

    useEffect(() => {
        fetchProfileAndHabits();
    }, [fetchProfileAndHabits]);
    
    const handleHabitCreated = (newHabit: Habit) => {
        setHabits(prev => [...prev, newHabit]);
    };
    
    const handleHabitDeleted = (deletedHabitId: string) => {
        setHabits(prev => prev.filter(h => h.habitId !== deletedHabitId));
    };

    if (isLoading) {
        return <div className="flex h-screen items-center justify-center bg-gray-900 text-white"><p className="text-xl">Loading Dashboard...</p></div>;
    }

    return (
        <div className="flex h-screen bg-gray-900 font-sans text-white">
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
            <aside className="hidden md:flex w-64 bg-gray-800 shadow-md flex-col">
                <div className="p-6 text-2xl font-bold text-blue-400 border-b border-gray-700">🚀 HabitFlow</div>
                <div className="p-4 border-t border-gray-700 mt-auto">
                     <div className="flex items-center">
                        <div className="ml-3">
                            <p className="text-sm font-semibold">{userProfile?.name}</p>
                            <p className="text-xs text-gray-400">{userProfile?.email}</p>
                            <button onClick={onLogout} className="text-xs text-red-500 hover:underline">Logout</button>
                        </div>
                    </div>
                </div>
            </aside>
            <main className="flex-1 p-6 md:p-10 overflow-y-auto">
                 <header className="flex justify-between items-center mb-6">
                    <h1 className="text-3xl font-bold">Welcome, {userProfile?.name}!</h1>
                    <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-4 py-2 rounded-lg font-semibold shadow hover:bg-blue-700 transition">
                        <i className="fas fa-plus mr-2"></i>Add Habit
                    </button>
                 </header>
                 <HabitList habits={habits} onHabitDeleted={handleHabitDeleted} />
            </main>
            {isModalOpen && <CreateHabitModal onClose={() => setIsModalOpen(false)} onHabitCreated={handleHabitCreated} />}
        </div>
    );
};

// --- CreateHabitModal Component ---
const CreateHabitModal = ({ onClose, onHabitCreated }: CreateHabitModalProps) => {
    const [title, setTitle] = useState('');
    const [frequency, setFrequency] = useState<Habit['frequency']>('daily');
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [isSuggestionsLoading, setIsSuggestionsLoading] = useState(false);
    
    const callGeminiAPI = async (prompt: string): Promise<string> => {
        const apiKey = "";
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
        const payload = { contents: [{ parts: [{ text: prompt }] }] };
        try {
            const response = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (!response.ok) return `Error: ${response.statusText}`;
            const result = await response.json();
            return result.candidates?.[0]?.content?.parts?.[0]?.text || 'Could not get a response.';
        } catch (error) {
            return "An error occurred while contacting the AI.";
        }
    };

    const fetchHabitSuggestions = async () => {
        setIsSuggestionsLoading(true); setSuggestions([]);
        const prompt = "Suggest five diverse, healthy, productive daily habits as a simple list separated by newlines.";
        const responseText = await callGeminiAPI(prompt);
        setSuggestions(responseText.split('\n').filter(s => s.trim() !== ''));
        setIsSuggestionsLoading(false);
    };

    const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!title.trim()) return;
        try {
            const response = await api.post<Habit>('/habits', { title, frequency, description: '' });
            onHabitCreated(response.data);
            onClose();
        } catch (error) {
            console.error("Failed to create habit", error);
        }
    };
    
    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50">
            <div className="bg-gray-800 rounded-xl shadow-2xl p-8 w-full max-w-md">
                <h2 className="text-2xl font-bold mb-6 text-white">Add a New Habit</h2>
                <form onSubmit={handleCreate}>
                    <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g., Read for 15 minutes" className="w-full p-3 mb-4 bg-gray-700 text-white rounded" required />
                    <select value={frequency} onChange={e => setFrequency(e.target.value as Habit['frequency'])} className="w-full p-3 mb-6 bg-gray-700 text-white rounded">
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                    </select>
                     <div className="mb-6">
                        <button type="button" onClick={fetchHabitSuggestions} disabled={isSuggestionsLoading} className="w-full flex items-center justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50">
                            ✨ {isSuggestionsLoading ? 'Thinking...' : 'Suggest Habits with AI'}
                        </button>
                        {suggestions.length > 0 && (
                            <div className="mt-4 space-y-2">
                                {suggestions.map((s, i) => (<button key={i} type="button" onClick={() => setTitle(s)} className="w-full text-left p-2 rounded-md bg-gray-700 hover:bg-purple-900/50 transition-colors text-sm text-gray-200">{s}</button>))}
                            </div>
                        )}
                    </div>
                    <div className="flex justify-end space-x-4">
                        <button type="button" onClick={onClose} className="px-6 py-2 bg-gray-600 text-gray-200 rounded-lg hover:bg-gray-500 transition">Cancel</button>
                        <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">Save Habit</button>
                    </div>
                </form>
            </div>
        </div>
    );
};


// --- HabitList Component ---
const HabitList = ({ habits, onHabitDeleted }: HabitListProps) => {
    const handleDelete = async (habitId: string) => {
        if (window.confirm('Are you sure you want to delete this habit?')) {
            try {
                await api.delete(`/habits/${habitId}`);
                onHabitDeleted(habitId);
            } catch (error) {
                console.error("Failed to delete habit", error);
            }
        }
    };
    return (
         <div className="space-y-4">
            {habits.length === 0 && <p className="text-center text-gray-500 mt-10">You haven't created any habits yet.</p>}
            {habits.map((habit: Habit) => (
                <div key={habit.habitId} className="bg-gray-800 p-4 rounded-lg shadow-md flex justify-between items-center">
                    <div>
                        <p className="font-bold">{habit.title}</p>
                        <p className="text-sm text-gray-400 capitalize">{habit.frequency}</p>
                    </div>
                    <button onClick={() => handleDelete(habit.habitId)} className="text-gray-400 hover:text-red-500 transition">
                        <i className="fas fa-trash-alt"></i>
                    </button>
                </div>
            ))}
        </div>
    );
};

// --- Landing Page & Auth Forms ---
const LandingPage = ({ onLoginSuccess }: LandingPageProps) => {
    const [isLoginView, setIsLoginView] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');
        const form = e.currentTarget;
        const email = (form.elements.namedItem('email') as HTMLInputElement).value;
        const password = (form.elements.namedItem('password') as HTMLInputElement).value;
        try {
            const response = await api.post('/login', { email, password });
            localStorage.setItem('authToken', response.data.token);
            onLoginSuccess();
        } catch (err) {
            if (axios.isAxiosError(err) && err.response) {
                setError(err.response.data.message || 'Login failed.');
            } else {
                setError('An unknown error occurred.');
            }
        }
    };

    const handleSignup = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');
        setMessage('');
        const form = e.currentTarget;
        const name = (form.elements.namedItem('name') as HTMLInputElement).value;
        const email = (form.elements.namedItem('email') as HTMLInputElement).value;
        const password = (form.elements.namedItem('password') as HTMLInputElement).value;
        try {
            await api.post('/signup', { name, email, password });
            setMessage('Signup successful! Please log in to continue.');
            setIsLoginView(true);
        } catch (err) {
             if (axios.isAxiosError(err) && err.response) {
                setError(err.response.data.message || 'Signup failed.');
            } else {
                setError('An unknown error occurred.');
            }
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white">
            <div className="w-full max-w-md p-8 bg-gray-800 rounded-lg shadow-lg">
                <h2 className="text-3xl font-bold text-center mb-2">🚀 HabitFlow</h2>
                <h3 className="text-xl text-gray-400 text-center mb-6">{isLoginView ? 'Welcome Back' : 'Create Your Account'}</h3>
                
                {error && <p className="bg-red-500/20 text-red-400 text-sm p-3 rounded-md mb-4 text-center">{error}</p>}
                {message && <p className="bg-green-500/20 text-green-400 text-sm p-3 rounded-md mb-4 text-center">{message}</p>}

                {isLoginView ? (
                    <form onSubmit={handleLogin} className="space-y-4">
                        <input name="email" type="email" placeholder="Email" required className="w-full p-3 bg-gray-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-500" />
                        <input name="password" type="password" placeholder="Password" required className="w-full p-3 bg-gray-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-500" />
                        <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 p-3 rounded font-bold transition-colors">Login</button>
                    </form>
                ) : (
                    <form onSubmit={handleSignup} className="space-y-4">
                        <input name="name" type="text" placeholder="Name" required className="w-full p-3 bg-gray-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-500" />
                        <input name="email" type="email" placeholder="Email" required className="w-full p-3 bg-gray-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-500" />
                        <input name="password" type="password" placeholder="Password" required className="w-full p-3 bg-gray-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-500" />
                        <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 p-3 rounded font-bold transition-colors">Sign Up</button>
                    </form>
                )}
                <p className="text-center text-sm mt-6">
                    {isLoginView ? "Don't have an account? " : "Already have an account? "}
                    <button onClick={() => { setIsLoginView(!isLoginView); setError(''); setMessage(''); }} className="text-blue-400 hover:underline font-semibold">
                        {isLoginView ? 'Sign Up' : 'Login'}
                    </button>
                </p>
            </div>
        </div>
    );
};

