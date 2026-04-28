import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Dice5, RefreshCcw, Search, ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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

interface ItemSummary {
  name: string;
  url: string;
}

interface ItemDetail {
  id: number;
  name: string;
  sprites: {
    default: string;
  };
  effect_entries: {
    effect: string;
    short_effect: string;
    language: { name: string };
  }[];
  generation: { name: string };
}

const POKE_API_BASE = 'https://pokeapi.co/api/v2';

export default function App() {
  const [activeTab, setActiveTab] = useState<'abilities' | 'items'>('abilities');
  const [allAbilities, setAllAbilities] = useState<AbilitySummary[]>([]);
  const [abilitiesByGen, setAbilitiesByGen] = useState<Record<number, AbilitySummary[]>>({});
  const [allItems, setAllItems] = useState<ItemSummary[]>([]);
  const [itemsByGen, setItemsByGen] = useState<Record<number, ItemSummary[]>>({});
  
  const [filterMode, setFilterMode] = useState<'individual' | 'range'>('range');
  const [genRange, setGenRange] = useState<{ from: number; to: number }>({ from: 1, to: 9 });
  const [selectedGens, setSelectedGens] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  
  const [randomizedAbilities, setRandomizedAbilities] = useState<AbilityDetail[]>([]);
  const [randomizedItems, setRandomizedItems] = useState<ItemDetail[]>([]);
  
  const [loading, setLoading] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [count, setCount] = useState<number | "">(1);
  const [error, setError] = useState<string | null>(null);

  // Fetch abilities and items on mount
  useEffect(() => {
    const fetchPokéData = async () => {
      try {
        setLoadingInitial(true);
        
        // Fetch abilities by generation
        const genPromises = Array.from({ length: 9 }, (_, i) => i + 1).map(async (genId) => {
          const response = await fetch(`${POKE_API_BASE}/generation/${genId}`);
          const data = await response.json();
          return { 
            genId, 
            abilities: (data.abilities || []) as AbilitySummary[]
          };
        });

        // Fetch battle-relevant items by specific categories to optimize results
        const battleCategories = [
          'held-items', 'choice', 'stat-boosts', 'battle-items', 
          'berries', 'medicine', 'type-enhancement', 'plates',
          'jewels', 'bad-held-items'
        ];

        const itemPromises = battleCategories.map(async (catName) => {
          try {
            const res = await fetch(`${POKE_API_BASE}/item-category/${catName}`);
            if (!res.ok) return [];
            const data = await res.json();
            return data.items as ItemSummary[];
          } catch {
            return [];
          }
        });

        const [genResults, itemResults] = await Promise.all([
          Promise.all(genPromises),
          Promise.all(itemPromises)
        ]);

        const absMapping: Record<number, AbilitySummary[]> = {};
        let totalAbs: AbilitySummary[] = [];

        genResults.forEach(({ genId, abilities }) => {
          absMapping[genId] = abilities;
          totalAbs = [...totalAbs, ...abilities];
        });

        // Flatten and unique-ify the item results, filtering out unwanted items
        const itemPool = itemResults.flat();
        const skipKeywords = ['dynamax', 'gigantamax', 'max-soup', 'max-honey', 'max-mushrooms', 'wishing-piece', 'dire-hit', 'guard-spec'];
        
        const uniqueItemsMap = new Map();
        itemPool.forEach(item => {
          const name = item.name.toLowerCase();
          const isXItem = name.startsWith('x-') && name.length > 2; // Avoid single 'x'
          const containsSkipKeyword = skipKeywords.some(k => name.includes(k));
          
          if (!isXItem && !containsSkipKeyword) {
            uniqueItemsMap.set(item.name, item);
          }
        });
        const totalItems = Array.from(uniqueItemsMap.values());

        setAbilitiesByGen(absMapping);
        setAllAbilities(totalAbs);
        setAllItems(totalItems);
      } catch (err) {
        setError('Failed to fetch PokéDex data. Please check your connection.');
      } finally {
        setLoadingInitial(false);
      }
    };

    fetchPokéData();
  }, []);

  const getFilteredPool = useCallback(() => {
    if (activeTab === 'abilities') {
      const genMapping = abilitiesByGen;
      if (filterMode === 'individual') {
        if (selectedGens.length === 0) return allAbilities;
        return selectedGens.flatMap(genId => genMapping[genId] || []);
      } else {
        const pool: AbilitySummary[] = [];
        for (let i = genRange.from; i <= genRange.to; i++) {
          if (genMapping[i]) pool.push(...genMapping[i]);
        }
        return pool;
      }
    } else {
      // For items, we return the whole pool and filter by generation during the roll process
      // because the API doesn't provide a direct items-by-generation mapping without fetching details.
      return allItems;
    }
  }, [filterMode, selectedGens, genRange, abilitiesByGen, allAbilities, allItems, activeTab]);

  const handleRandomize = useCallback(async () => {
    const pool = getFilteredPool();
    if (pool.length === 0) return;
    
    if (count === "" || count <= 0) {
      setError(`Please enter a number greater than 0 to roll ${activeTab}.`);
      return;
    }

    const safeCount = Math.min(Number(count), 20);
    if (Number(count) > 20) setCount(20);

    setLoading(true);
    setError(null);

    try {
      const shuffled = [...pool].sort(() => 0.5 - Math.random());
      const selectedDetails: any[] = [];
      let currentIndex = 0;
      const batchSize = 15; // Fetching in batches for speed

      const allowedGens = filterMode === 'individual' 
        ? selectedGens 
        : Array.from({ length: genRange.to - genRange.from + 1 }, (_, i) => genRange.from + i);

      const romanToNum: Record<string, number> = {
        'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5, 'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9
      };

      while (selectedDetails.length < safeCount && currentIndex < shuffled.length) {
        const batch = shuffled.slice(currentIndex, currentIndex + batchSize);
        currentIndex += batchSize;

        const results = await Promise.all(
          batch.map(async (item) => {
            try {
              const res = await fetch(item.url);
              if (!res.ok) return null;
              return await res.json();
            } catch {
              return null;
            }
          })
        );

        for (const detail of results) {
          if (!detail) continue;

          // Generation check for items
          if (activeTab === 'items') {
            const genName = detail.generation?.name;
            const genSuffix = genName?.split('-').pop() || '';
            const actualGenId = romanToNum[genSuffix] || 0;

            if (actualGenId !== 0 && !allowedGens.includes(actualGenId)) {
              continue;
            }
          }

          const enDescription = detail.effect_entries?.find((e: any) => e.language.name === 'en') ||
                               detail.flavor_text_entries?.find((e: any) => e.language.name === 'en');
          
          if (enDescription) {
            selectedDetails.push(detail);
            if (selectedDetails.length >= safeCount) break;
          }
        }
      }

      if (activeTab === 'abilities') {
        setRandomizedAbilities(selectedDetails);
      } else {
        setRandomizedItems(selectedDetails);
      }

      if (selectedDetails.length === 0) {
        setError(`No ${activeTab} found for the selected generation filter.`);
      }
    } catch (err) {
      setError(`Failed to randomize ${activeTab}. PokéAPI might be busy.`);
    } finally {
      setLoading(false);
    }
  }, [getFilteredPool, count, activeTab, selectedGens, genRange, filterMode]);

  const handleRerollSingle = async (index: number) => {
    const pool = getFilteredPool();
    if (pool.length === 0) return;
    
    try {
      let found = false;
      const currentList = activeTab === 'abilities' ? randomizedAbilities : randomizedItems;
      const currentIds = new Set(currentList.map((a: any) => a.id));
      
      const allowedGens = filterMode === 'individual' 
        ? selectedGens 
        : Array.from({ length: genRange.to - genRange.from + 1 }, (_, i) => genRange.from + i);

      const romanToNum: Record<string, number> = {
        'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5, 'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9
      };

      let attempts = 0;
      const batchSize = 10;

      while (!found && attempts < 100) {
        attempts += batchSize;
        const batch = Array.from({ length: batchSize }, () => pool[Math.floor(Math.random() * pool.length)]);
        
        const results = await Promise.all(
          batch.map(async (item) => {
            try {
              const res = await fetch(item.url);
              return await res.json();
            } catch {
              return null;
            }
          })
        );

        for (const detail of results) {
          if (!detail) continue;

          // Gen check
          if (activeTab === 'items') {
            const genName = detail.generation?.name;
            const genSuffix = genName?.split('-').pop() || '';
            const actualGenId = romanToNum[genSuffix] || 0;
            if (actualGenId !== 0 && !allowedGens.includes(actualGenId)) continue;
          }

          const enDescription = detail.effect_entries?.find((e: any) => e.language.name === 'en') ||
                               detail.flavor_text_entries?.find((e: any) => e.language.name === 'en');
          const notDuplicate = !currentIds.has(detail.id);

          if (enDescription && notDuplicate) {
            const newList = [...currentList];
            newList[index] = detail;
            if (activeTab === 'abilities') {
              setRandomizedAbilities(newList as AbilityDetail[]);
            } else {
              setRandomizedItems(newList as ItemDetail[]);
            }
            found = true;
            break;
          }
        }
      }
    } catch (err) {
      setError(`Failed to reroll ${activeTab.slice(0, -1)}.`);
    }
  };

  const toggleGen = (gen: number) => {
    setSelectedGens(prev => 
      prev.includes(gen) 
        ? (prev.length > 1 ? prev.filter(g => g !== gen) : prev) 
        : [...prev, gen].sort((a, b) => a - b)
    );
  };

  const formatName = (name: string) => {
    return name.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const getEnglishEffect = (entity: any) => {
    const entry = entity.effect_entries?.find((e: any) => e.language.name === 'en');
    if (entry) return entry.short_effect || entry.effect;
    
    const flavorEntry = entity.flavor_text_entries?.find((e: any) => e.language.name === 'en');
    return flavorEntry ? flavorEntry.text || flavorEntry.flavor_text : 'No description available.';
  };

  const getGenNumber = (genName: string | undefined) => {
    if (!genName) return 'Unknown Gen';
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
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans selection:bg-red-100 flex flex-col">
      <header className="sticky top-0 z-50 w-full border-b border-gray-200 bg-white/80 backdrop-blur-md">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center">
              <div className="w-4 h-4 bg-white rounded-full" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 hidden sm:block">
              PokéDex <span className="text-red-500 underline decoration-2 underline-offset-4">Randomizer</span>
            </h1>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:hidden">
              PR<span className="text-red-500">Z</span>
            </h1>
          </div>

          <div className="flex bg-gray-100 p-1 rounded-full">
            <button
              onClick={() => setActiveTab('abilities')}
              className={cn(
                "px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all",
                activeTab === 'abilities' ? "bg-white shadow-sm text-red-600" : "text-gray-400 hover:text-gray-600"
              )}
            >
              Abilities
            </button>
            <button
              onClick={() => setActiveTab('items')}
              className={cn(
                "px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all",
                activeTab === 'items' ? "bg-white shadow-sm text-red-600" : "text-gray-400 hover:text-gray-600"
              )}
            >
              Items
            </button>
          </div>
          
          <div className="flex items-center gap-4">
            <Badge variant="secondary" className="font-mono text-xs hidden md:flex">
              {filterMode === 'range' 
                ? `Gens ${genRange.from}-${genRange.to}`
                : selectedGens.length === 9 
                  ? "Gens 1-9" 
                  : selectedGens.length === 1 
                    ? `Gen ${selectedGens[0]}` 
                    : `Filtered (${selectedGens.length})`}
            </Badge>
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
              Roll for <span className="text-red-500">{activeTab === 'abilities' ? 'Abilities.' : 'Items.'}</span>
            </h2>
            <p className="text-gray-500 max-w-lg mx-auto">
              Get randomized {activeTab} from generations 1 to 9. Perfect for challenge runs or theorycrafting.
            </p>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="flex flex-col items-center gap-6 max-w-2xl mx-auto px-4"
          >
            {/* Filter Mode Switcher */}
            <div className="flex items-center gap-4">
              <span className="text-[10px] font-black text-gray-300 uppercase tracking-widest">Filter By:</span>
              <div className="flex bg-gray-100 p-1 rounded-xl">
                <button
                  onClick={() => setFilterMode('individual')}
                  className={cn(
                    "px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all",
                    filterMode === 'individual' ? "bg-white shadow-sm text-red-600" : "text-gray-400 hover:text-gray-600"
                  )}
                >
                  Specific
                </button>
                <button
                  onClick={() => setFilterMode('range')}
                  className={cn(
                    "px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all",
                    filterMode === 'range' ? "bg-white shadow-sm text-red-600" : "text-gray-400 hover:text-gray-600"
                  )}
                >
                  Range
                </button>
              </div>
            </div>

            {filterMode === 'individual' ? (
              <div className="flex flex-wrap justify-center gap-2">
                {Array.from({ length: 9 }, (_, i) => i + 1).map((gen) => (
                  <Button
                    key={`gen-filter-${gen}`}
                    variant={selectedGens.includes(gen) ? "default" : "outline"}
                    size="sm"
                    onClick={() => toggleGen(gen)}
                    className={cn(
                      "rounded-full h-8 px-4 text-[10px] font-bold uppercase tracking-widest transition-all",
                      selectedGens.includes(gen) 
                        ? "bg-red-500 hover:bg-red-600 text-white border-transparent shadow-md shadow-red-100" 
                        : "text-gray-400 hover:text-red-500 hover:border-red-200"
                    )}
                  >
                    Gen {gen}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-white p-2 rounded-2xl border border-gray-100 shadow-xl shadow-red-500/5">
                <div className="flex items-center">
                  <div className="flex flex-col px-4 py-1.5 rounded-xl transition-colors group">
                    <span className="text-[9px] font-black text-red-500 uppercase tracking-[0.2em] mb-1">Start</span>
                    <Select 
                      value={genRange.from.toString()} 
                      onValueChange={(val) => setGenRange(prev => ({ ...prev, from: parseInt(val) }))}
                    >
                      <SelectTrigger className="border-none bg-transparent hover:bg-red-50 h-auto p-0 focus-visible:ring-0 shadow-none font-bold text-gray-900 pr-1 transition-all">
                        <SelectValue placeholder="Gen 1" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-gray-100 shadow-2xl p-1 overflow-hidden min-w-[120px]">
                        <div className="px-2 py-1.5 mb-1 text-[8px] font-black uppercase tracking-[0.2em] text-red-500/50">Start Generation</div>
                        {Array.from({ length: 9 }, (_, i) => i + 1).map(g => (
                          <SelectItem 
                            key={`from-${g}`} 
                            value={g.toString()} 
                            disabled={g > genRange.to}
                            className="rounded-xl text-xs font-bold py-2 focus:bg-red-50 focus:text-red-600 transition-colors cursor-pointer data-[selected]:bg-red-500 data-[selected]:text-white"
                          >
                            Generation {g}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="w-10 flex items-center justify-center">
                    <div className="w-6 h-[1px] bg-gray-100" />
                  </div>

                  <div className="flex flex-col px-4 py-1.5 rounded-xl transition-colors group">
                    <span className="text-[9px] font-black text-red-500 uppercase tracking-[0.2em] mb-1">End</span>
                    <Select 
                      value={genRange.to.toString()} 
                      onValueChange={(val) => setGenRange(prev => ({ ...prev, to: parseInt(val) }))}
                    >
                      <SelectTrigger className="border-none bg-transparent hover:bg-red-50 h-auto p-0 focus-visible:ring-0 shadow-none font-bold text-gray-900 pr-1 transition-all">
                        <SelectValue placeholder="Gen 9" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl border-gray-100 shadow-2xl p-1 overflow-hidden min-w-[120px]">
                        <div className="px-2 py-1.5 mb-1 text-[8px] font-black uppercase tracking-[0.2em] text-red-500/50">End Generation</div>
                        {Array.from({ length: 9 }, (_, i) => i + 1).map(g => (
                          <SelectItem 
                            key={`to-${g}`} 
                            value={g.toString()} 
                            disabled={g < genRange.from}
                            className="rounded-xl text-xs font-bold py-2 focus:bg-red-50 focus:text-red-600 transition-colors cursor-pointer data-[selected]:bg-red-500 data-[selected]:text-white"
                          >
                            Generation {g}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </motion.div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-md mx-auto">
            <div className="relative w-full sm:w-32">
              <Input
                type="number"
                min={0}
                max={20}
                value={count}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '') {
                    setCount('');
                  } else {
                    setCount(parseInt(val) || 0);
                  }
                }}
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
              Array.from({ length: Number(count) || 1 }).map((_, i) => (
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
            ) : (activeTab === 'abilities' ? randomizedAbilities : randomizedItems).length > 0 ? (
              (activeTab === 'abilities' ? randomizedAbilities : randomizedItems).map((entity: any, index) => (
                <motion.div
                  key={entity.id}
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
                      <div className="flex gap-4">
                        {activeTab === 'items' && entity.sprites?.default && (
                          <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center p-2">
                            <img src={entity.sprites.default} alt={entity.name} className="w-full h-full object-contain" />
                          </div>
                        )}
                        <div>
                          <CardTitle className="text-xl font-bold group-hover:text-red-600 transition-colors">
                            {formatName(entity.name)}
                          </CardTitle>
                          <CardDescription className="font-mono text-xs mt-1">
                            {getGenNumber(entity.generation?.name)}
                          </CardDescription>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[10px] uppercase tracking-wider text-gray-400 border-gray-200">
                        #{entity.id}
                      </Badge>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-gray-600 leading-relaxed italic">
                        "{getEnglishEffect(entity)}"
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
                  <h3 className="text-lg font-semibold text-gray-900">No {activeTab} rolled yet</h3>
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

      <footer className="py-4 border-t border-gray-100 bg-white mt-auto w-full">
        <div className="container mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-2">
          <div className="flex items-center gap-4 text-[10px] text-gray-400 font-bold uppercase tracking-widest">
            <span>© PokéAbility Randomizer</span>
            <span className="hidden sm:inline opacity-30">|</span>
            <span className="normal-case font-medium tracking-normal opacity-70">© Nintendo/Creatures/GAME FREAK</span>
          </div>
          <a href="https://pokeapi.co/" target="_blank" rel="noreferrer" className="text-[10px] text-gray-400 font-bold uppercase tracking-widest hover:text-red-500 transition-colors">
            Powered by PokéAPI
          </a>
        </div>
      </footer>
    </div>
  );
}
