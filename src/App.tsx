import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Dice5, RefreshCcw, Info, Search, Github } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface AbilitySummary {
  name: string;
  url: string;
}

interface AbilityDetail {
  id: number;
  name: string;
  effect_entries: {
    effect: string;
    short_effect: string;
    language: { name: string };
  }[];
  generation: { name: string };
}

const POKE_API_BASE = 'https://pokeapi.co/api/v2';

export default function App() {
  const [allAbilities, setAllAbilities] = useState<AbilitySummary[]>([]);
  const [randomizedAbilities, setRandomizedAbilities] = useState<AbilityDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [count, setCount] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // Fetch all abilities on mount
  useEffect(() => {
    const fetchAllAbilities = async () => {
      try {
        setLoadingInitial(true);
        const response = await fetch(`${POKE_API_BASE}/ability?limit=1000`);
        const data = await response.json();
        setAllAbilities(data.results);
      } catch (err) {
        setError('Failed to fetch abilities. Please check your connection.');
      } finally {
        setLoadingInitial(false);
      }
    };
    fetchAllAbilities();
  }, []);

  const handleRandomize = useCallback(async () => {
    if (allAbilities.length === 0) return;
    
    // Validate count
    const safeCount = Math.min(Math.max(1, count), 20);
    if (count > 20) setCount(20);
    if (count < 1) setCount(1);

    setLoading(true);
    setError(null);

    try {
      // Shuffle and pick more than needed in case some have no description
      const shuffled = [...allAbilities].sort(() => 0.5 - Math.random());
      const selectedDetails: AbilityDetail[] = [];
      let currentIndex = 0;

      while (selectedDetails.length < safeCount && currentIndex < shuffled.length) {
        const item = shuffled[currentIndex];
        const res = await fetch(item.url);
        const detail: AbilityDetail = await res.json();
        
        // Check if it has an English description
        const hasDescription = detail.effect_entries.some(e => e.language.name === 'en');
        if (hasDescription) {
          selectedDetails.push(detail);
        }
        currentIndex++;
      }

      setRandomizedAbilities(selectedDetails);
    } catch (err) {
      setError('Failed to randomize. PokéAPI might be busy.');
    } finally {
      setLoading(false);
    }
  }, [allAbilities, count]);

  const handleRerollSingle = async (index: number) => {
    if (allAbilities.length === 0) return;
    
    try {
      let found = false;
      const currentIds = new Set(randomizedAbilities.map(a => a.id));
      
      // Try to find a new random ability with a description
      while (!found) {
        const randomItem = allAbilities[Math.floor(Math.random() * allAbilities.length)];
        const res = await fetch(randomItem.url);
        const detail: AbilityDetail = await res.json();
        
        const hasDescription = detail.effect_entries.some(e => e.language.name === 'en');
        const notDuplicate = !currentIds.has(detail.id);

        if (hasDescription && notDuplicate) {
          const newList = [...randomizedAbilities];
          newList[index] = detail;
          setRandomizedAbilities(newList);
          found = true;
        }
      }
    } catch (err) {
      setError('Failed to reroll ability.');
    }
  };

  const formatName = (name: string) => {
    return name.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const getEnglishEffect = (ability: AbilityDetail) => {
    const entry = ability.effect_entries.find(e => e.language.name === 'en');
    return entry ? entry.short_effect : 'No description available.';
  };

  const getGenNumber = (genName: string) => {
    const map: Record<string, string> = {
      'generation-i': 'Gen 1',
      'generation-ii': 'Gen 2',
      'generation-iii': 'Gen 3',
      'generation-iv': 'Gen 4',
      'generation-v': 'Gen 5',
      'generation-vi': 'Gen 6',
      'generation-vii': 'Gen 7',
      'generation-viii': 'Gen 8',
      'generation-ix': 'Gen 9',
    };
    return map[genName] || genName;
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans selection:bg-red-100">
      <header className="sticky top-0 z-50 w-full border-b border-gray-200 bg-white/80 backdrop-blur-md">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center">
              <div className="w-4 h-4 bg-white rounded-full" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 hidden sm:block">
              PokéAbility <span className="text-red-500 underline decoration-2 underline-offset-4">Randomizer</span>
            </h1>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:hidden">
              PA<span className="text-red-500">R</span>
            </h1>
          </div>
          
          <div className="flex items-center gap-4">
            <Badge variant="secondary" className="font-mono text-xs hidden md:flex">
              Gens 1-9
            </Badge>
            <a 
              href="https://github.com/PokeAPI" 
              target="_blank" 
              rel="noreferrer"
              className="text-gray-500 hover:text-gray-900 transition-colors"
            >
              <Github className="w-5 h-5" />
            </a>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 md:py-12 max-w-4xl">
        <section className="mb-12 text-center space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-2"
          >
            <h2 className="text-4xl md:text-5xl font-extrabold tracking-tighter text-gray-900">
              Roll for <span className="text-red-500">Chaos.</span>
            </h2>
            <p className="text-gray-500 max-w-lg mx-auto">
              Get randomized Pokemon abilities from every generation. Perfect for challenge runs, fangames, or pure curiosity.
            </p>
          </motion.div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-md mx-auto">
            <div className="relative w-full sm:w-32">
              <Input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(e) => setCount(parseInt(e.target.value) || 1)}
                className="pl-10 text-lg py-6 focus-visible:ring-red-500"
                placeholder="1"
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            </div>
            
            <Button 
              size="lg" 
              disabled={loading || loadingInitial}
              onClick={handleRandomize}
              className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white gap-2 py-6 px-8 rounded-xl shadow-lg shadow-red-200 transition-all active:scale-95"
            >
              {loading ? (
                <RefreshCcw className="w-5 h-5 animate-spin" />
              ) : (
                <Dice5 className="w-5 h-5" />
              )}
              {loading ? 'Rolling...' : 'Randomize'}
            </Button>
          </div>

          {error && (
            <motion.p 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="text-sm text-red-500 font-medium"
            >
              {error}
            </motion.p>
          )}
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AnimatePresence mode="popLayout">
            {loading ? (
              Array.from({ length: count }).map((_, i) => (
                <Card key={`skeleton-${i}`} className="border-gray-100 shadow-sm overflow-hidden">
                  <CardHeader className="space-y-2">
                    <Skeleton className="h-6 w-3/4" />
                    <Skeleton className="h-4 w-1/4" />
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-20 w-full" />
                  </CardContent>
                </Card>
              ))
            ) : randomizedAbilities.length > 0 ? (
              randomizedAbilities.map((ability, index) => (
                <motion.div
                  key={ability.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -20 }}
                  transition={{ delay: index * 0.05, type: 'spring', stiffness: 300, damping: 25 }}
                >
                  <Card className="h-full border-gray-200 hover:border-red-300 transition-all shadow-sm hover:shadow-md group relative overflow-hidden">
                    <div className="absolute top-4 right-4">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="h-10 px-3 md:px-4 rounded-xl bg-white shadow-sm border border-gray-100 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-all gap-2 active:scale-95"
                        onClick={() => handleRerollSingle(index)}
                      >
                        <RefreshCcw className="h-3.5 w-3.5" />
                        <span className="text-[10px] font-bold uppercase tracking-widest hidden sm:inline">Reroll</span>
                      </Button>
                    </div>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 pr-16 sm:pr-28">
                      <div>
                        <CardTitle className="text-xl font-bold group-hover:text-red-600 transition-colors">
                          {formatName(ability.name)}
                        </CardTitle>
                        <CardDescription className="font-mono text-xs mt-1">
                          {getGenNumber(ability.generation.name)}
                        </CardDescription>
                      </div>
                      <Badge variant="outline" className="text-[10px] uppercase tracking-wider text-gray-400 border-gray-200">
                        #{ability.id}
                      </Badge>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-gray-600 leading-relaxed italic">
                        "{getEnglishEffect(ability)}"
                      </p>
                    </CardContent>
                  </Card>
                </motion.div>
              ))
            ) : !loadingInitial && (
              <div className="col-span-full py-20 text-center space-y-4">
                <div className="mx-auto w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center text-gray-400">
                  <Dice5 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-lg font-semibold text-gray-900">No abilities rolled yet</h3>
                  <p className="text-gray-500 text-sm">Enter a number and hit Randomize to start!</p>
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>

        {loadingInitial && (
          <div className="flex flex-col items-center justify-center py-20 space-y-4">
            <RefreshCcw className="w-8 h-8 text-red-500 animate-spin" />
            <p className="text-sm text-gray-500 font-medium animate-pulse">Loading PokéDex data...</p>
          </div>
        )}
      </main>

      <footer className="mt-20 py-12 border-t border-gray-100 bg-white">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <p className="text-sm font-semibold text-gray-900">PokéAbility Randomizer</p>
            <p className="text-xs text-gray-400 max-w-xs">
              Data provided by PokéAPI. Images and names © Nintendo/Creatures Inc./GAME FREAK inc.
            </p>
          </div>
          
          <div className="flex gap-4">
             <a 
               href="https://pokeapi.co/" 
               target="_blank" 
               rel="noreferrer"
               className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-xs gap-2 rounded-full h-8")}
             >
                <Info className="w-3 h-3" />
                API Docs
             </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
