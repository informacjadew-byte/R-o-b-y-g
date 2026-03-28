import { useAuth } from "@/_core/hooks/useAuth";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Download, Building2, MapPin, TrendingUp, HomeIcon, ParkingCircle, Box, Save, Trash2, Edit2, X } from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Apartment {
  number: string;
  area_usable: number;
  floor: number;
  rooms: number;
  price_total: number;
  price_per_m2: number;
  price_lowest_30days?: number;
  status: string;
  url: string;
}

interface ParkingSpace {
  number: string;
  price_total: number;
  status: string;
}

interface StorageUnit {
  number: string;
  area_usable: number;
  price_total: number;
  price_per_m2: number;
  status: string;
}

interface ScrapeResult {
  success: boolean;
  apartments: Apartment[];
  count: number;
  metadata?: any;
  error?: string;
}

type TabType = 'apartments' | 'parkings' | 'storages';

// Building rule extraction function
const extractBuilding = (number: string, rule: string): string => {
  if (!number || !rule) return number;
  
  if (rule.startsWith('dot_')) {
    const dotIndex = parseInt(rule.split('_')[1]);
    const parts = number.split('.');
    if (dotIndex === 1) return parts[0]; // First letter before first dot
    if (dotIndex === 2) return parts.slice(0, 2).join('.'); // All before second dot
    if (dotIndex === 3) return parts.slice(0, 3).join('.'); // All before third dot
  } else if (rule.startsWith('slash_')) {
    const slashIndex = parseInt(rule.split('_')[1]);
    const parts = number.split('/');
    if (slashIndex >= 1 && slashIndex <= 5) {
      return parts[slashIndex - 1] || '';
    }
  }
  return number;
};

const BUILDING_RULES = [
  { value: 'dot_1', label: 'Kropka: Pierwsza litera (np. J.0M04 → J)' },
  { value: 'dot_2', label: 'Kropka: Wszystko przed drugą (np. J.0M04 → J.0M)' },
  { value: 'dot_3', label: 'Kropka: Wszystko przed trzecią (np. J.0M04 → J.0M.04)' },
  { value: 'slash_1', label: 'Ukośnik: Segment 1 (np. RM/1B/F/0/1 → RM)' },
  { value: 'slash_2', label: 'Ukośnik: Segment 2 (np. RM/1B/F/0/1 → 1B)' },
  { value: 'slash_3', label: 'Ukośnik: Segment 3 (np. RM/1B/F/0/1 → F)' },
  { value: 'slash_4', label: 'Ukośnik: Segment 4 (np. RM/1B/F/0/1 → 0)' },
  { value: 'slash_5', label: 'Ukośnik: Segment 5 (np. RM/1B/F/0/1 → 1)' },
];

interface HomeProps {
  onLogout?: () => void;
}

export default function Home({ onLogout }: HomeProps) {
  let { user, loading: authLoading, error, isAuthenticated, logout } = useAuth();

  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScrapeResult | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [parkingLoading, setParkingLoading] = useState(false);
  const [storageLoading, setStorageLoading] = useState(false);
  const [parkings, setParkings] = useState<ParkingSpace[]>([]);
  const [storages, setStorages] = useState<StorageUnit[]>([]);
  const [activeTab, setActiveTab] = useState<TabType>('apartments');
  const [investmentTitle, setInvestmentTitle] = useState('');
  
  // Saved investments state
  const [savedInvestments, setSavedInvestments] = useState<any[]>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [investmentName, setInvestmentName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingUrl, setEditingUrl] = useState('');
  const [editingBuildingRule, setEditingBuildingRule] = useState('dot_1');
  const [showMyInvestments, setShowMyInvestments] = useState(false);
  const [editingBuildingRuleOnly, setEditingBuildingRuleOnly] = useState(false);
  const [sortConfig, setSortConfig] = useState<{key: string, direction: 'asc' | 'desc'}>({key: 'number', direction: 'asc'});
  
  // Scraper authentication state
  const [scraperPassword, setScraperPassword] = useState('');
  const [scraperAuthenticated, setScraperAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [showChangePasswordDialog, setShowChangePasswordDialog] = useState(false);
  const [changePasswordForm, setChangePasswordForm] = useState({
    changeAccessPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [selectedInvestment, setSelectedInvestment] = useState<any>(null);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('06:00');
  const [scheduleEmail, setScheduleEmail] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);
  const updateScheduleMutation = trpc.schedule.updateSchedule.useMutation({
    onSuccess: () => {
      toast.success('Harmonogram zapisany!');
      refetchInvestments();
      setScheduleTime('06:00');
      setScheduleEmail('');
    },
    onError: (error) => {
      toast.error(error.message || 'Blad podczas zapisywania harmonogramu');
    },
  });

  const sendEmailNowMutation = trpc.schedule.sendEmailNow.useMutation({
    onSuccess: () => {
      toast.success('Email wysłany!');
      refetchInvestments();
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas wysyłania emaila');
    },
  });

  const exportPromotionsMutation = trpc.schedule.exportPromotions.useMutation({
    onSuccess: (result: any) => {
      if (result.success && result.bufferBase64) {
        const binaryString = atob(result.bufferBase64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = result.filename || 'promocje.xlsx';
        a.click();
        URL.revokeObjectURL(blobUrl);
        toast.success(result.message || 'Pobrano promocje!');
      } else {
        toast.error(result.message || 'Błąd podczas pobierania promocji');
      }
    },
    onError: (error: any) => {
      toast.error(error.message || 'Błąd podczas pobierania promocji');
    },
  });

  // tRPC queries and mutations
  const { data: savedInvestmentsData, refetch: refetchInvestments } = trpc.investments.list.useQuery();
  
  const createInvestmentMutation = trpc.investments.create.useMutation({
    onSuccess: () => {
      toast.success('Inwestycja zapisana!');
      setShowSaveDialog(false);
      setInvestmentName('');
      refetchInvestments();
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas zapisywania inwestycji');
    },
  });

  const updateInvestmentMutation = trpc.investments.update.useMutation({
    onSuccess: () => {
      toast.success('Inwestycja zaktualizowana!');
      setEditingId(null);
      setEditingBuildingRuleOnly(false);
      refetchInvestments();
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas aktualizacji inwestycji');
    },
  });

  const updateBuildingRuleMutation = trpc.investments.updateBuildingRule.useMutation({
    onSuccess: () => {
      toast.success('Reguła budynku zaktualizowana!');
      setEditingId(null);
      setEditingBuildingRuleOnly(false);
      refetchInvestments();
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas aktualizacji reguły');
    },
  });

  const deleteInvestmentMutation = trpc.investments.delete.useMutation({
    onSuccess: () => {
      toast.success('Inwestycja usunięta!');
      refetchInvestments();
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas usuwania inwestycji');
    },
  });

  // Update saved investments when data changes
  useEffect(() => {
    if (savedInvestmentsData) {
      setSavedInvestments(savedInvestmentsData);
    }
  }, [savedInvestmentsData]);
  
  // Check scraper authentication on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await fetch('/api/trpc/scraperAuth.isAuthenticated?batch=1', {
          credentials: 'include'
        });
        const data = await response.json();
        if (Array.isArray(data)) {
          setScraperAuthenticated(data[0]?.result?.data?.authenticated || false);
        }
      } catch (error) {
        console.error('Error checking auth:', error);
      } finally {
        setCheckingAuth(false);
      }
    };
    checkAuth();
  }, []);

  const scrapeMutation = trpc.scraper.scrape.useMutation({
    onSuccess: (data: any) => {
      setResult(data as ScrapeResult);
      toast.success(`Pobrano ${data.count} mieszkań!`);
      setLoading(false);
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas scrapowania');
      setLoading(false);
    },
  });

  const scrapePdfsMutation = trpc.scraper.scrapePdfs.useMutation({
    onSuccess: (data: any) => {
      toast.success(`Pobrano linki do ${data.results.length} planów PDF!`);
      setPdfLoading(false);
      if (result) {
        const updatedApartments = result.apartments.map(apt => {
          const pdfResult = data.results.find((r: any) => r.number === apt.number);
          return pdfResult ? { ...apt, pdfUrl: pdfResult.pdfUrl } : apt;
        });
        setResult({ ...result, apartments: updatedApartments });
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas pobierania planów PDF');
      setPdfLoading(false);
    },
  });

  const scrapeParkingsMutation = trpc.scraper.scrapeParkings.useMutation({
    onSuccess: (data: any) => {
      setParkings(data.parkings);
      toast.success(`Pobrano ${data.count} miejsc postojowych!`);
      setParkingLoading(false);
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas scrapowania parkingów');
      setParkingLoading(false);
    },
  });

  const scrapeStoragesMutation = trpc.scraper.scrapeStorages.useMutation({
    onSuccess: (data: any) => {
      setStorages(data.storages);
      toast.success(`Pobrano ${data.count} komórek!`);
      setStorageLoading(false);
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd podczas scrapowania komórek');
      setStorageLoading(false);
    },
  });

  const handleScrape = async () => {
    if (!url) {
      toast.error('Wprowadź URL inwestycji ROBYG');
      return;
    }

    setLoading(true);
    const titleMatch = url.match(/inwestycje\/([^/]+)/);
    setInvestmentTitle(titleMatch ? titleMatch[1] : 'Inwestycja');
    scrapeMutation.mutate({ url });
  };

  const handleScrapePdfs = () => {
    if (!result?.apartments) {
      toast.error('Najpierw pobierz mieszkania');
      return;
    }
    
    const apartments = result.apartments.filter(apt => 
      apt.status === 'dostępne' || apt.status === 'zarezerwowane'
    );

    toast.info(`Pobieranie planów PDF dla ${apartments.length} mieszkań...`);
    setPdfLoading(true);
    scrapePdfsMutation.mutate({ apartments, investmentUrl: url });
  };

  const handleScrapeParkings = () => {
    if (!url) {
      toast.error('Najpierw pobierz mieszkania');
      return;
    }
    
    setParkingLoading(true);
    scrapeParkingsMutation.mutate({ url, investmentTitle });
  };

  const handleScrapeStorages = () => {
    if (!url) {
      toast.error('Najpierw pobierz mieszkania');
      return;
    }
    
    setStorageLoading(true);
    scrapeStoragesMutation.mutate({ url, investmentTitle });
  };

  const handleSaveInvestment = () => {
    if (!investmentName.trim()) {
      toast.error('Wpisz nazwę inwestycji');
      return;
    }
    createInvestmentMutation.mutate({ name: investmentName, url });
  };

  const handleSelectSavedInvestment = (selectedUrl: string) => {
    setUrl(selectedUrl);
  };

  const handleUpdateInvestment = (id: number) => {
    if (!editingName.trim()) {
      toast.error('Wpisz nazwę inwestycji');
      return;
    }
    updateInvestmentMutation.mutate({ id, name: editingName, url: editingUrl });
  };

  const handleUpdateBuildingRule = (id: number) => {
    updateBuildingRuleMutation.mutate({ id, buildingRule: editingBuildingRule });
  };

  const handleDeleteInvestment = (id: number) => {
    if (confirm('Czy na pewno chcesz usunąć tę inwestycję?')) {
      deleteInvestmentMutation.mutate({ id });
    }
  };

  const isUrlSaved = savedInvestments.some(inv => inv.url === url);

  const downloadExcel = async () => {
    if (!result) return;
    
    try {
      const response = await fetch('/api/export/excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...result, investmentUrl: url, parkings, storages })
      });
      
      if (!response.ok) {
        throw new Error('Blad eksportu do Excel');
      }
      
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
      const investmentName = investmentTitle || 'inwestycja';
      a.download = `${investmentName}_${dateStr}_${timeStr}.xlsx`;
      a.click();
      URL.revokeObjectURL(blobUrl);
      toast.success('Pobrano plik Excel (tylko dostepne i zarezerwowane)');
    } catch (error) {
      toast.error('Blad podczas pobierania pliku Excel');
    }
  };

  const downloadExcelTemplate = async () => {
    if (!result) return;
    
    try {
      const response = await fetch('/api/export/excel-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apartments: result.apartments, investmentUrl: url })
      });
      
      if (!response.ok) {
        throw new Error('Blad eksportu do szablonu Excel');
      }
      
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
      const investmentName = investmentTitle || 'inwestycja';
      a.download = `${investmentName}_${dateStr}_${timeStr}.xlsx`;
      a.click();
      URL.revokeObjectURL(blobUrl);
      toast.success('Pobrano szablon Excel - Aktualizacja Cennika');
    } catch (error) {
      toast.error('Blad podczas pobierania szablonu Excel');
    }
  };

  const downloadExcelPromotions = async () => {
    if (!result) {
      toast.error('Najpierw pobierz oferte');
      return;
    }

    try {
      const response = await fetch('/api/export/excel-promotions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apartments: result.apartments, investmentUrl: url })
      });
      
      if (!response.ok) {
        throw new Error('Blad eksportu do szablonu Excel');
      }
      
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
      const investmentName = investmentTitle || 'inwestycja';
      a.download = `${investmentName}_${dateStr}_${timeStr}_promocje.xlsx`;
      a.click();
      URL.revokeObjectURL(blobUrl);
      toast.success('Pobrano promocje Excel');
    } catch (error) {
      toast.error('Blad podczas pobierania promocji');
      console.error(error);
    }
  };

  const loginMutation = trpc.scraperAuth.login.useMutation({
    onSuccess: () => {
      setScraperAuthenticated(true);
      setScraperPassword('');
      toast.success('Zalogowano pomyślnie!');
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd logowania');
    },
  });

  const logoutMutation = trpc.scraperAuth.logout.useMutation({
    onSuccess: () => {
      setScraperAuthenticated(false);
      setScraperPassword('');
      toast.success('Wylogowano pomyślnie!');
    },
    onError: () => {
      toast.error('Błąd wylogowania');
    },
  });

  const changePasswordMutation = trpc.scraperAuth.changePassword.useMutation({
    onSuccess: () => {
      setShowChangePasswordDialog(false);
      setChangePasswordForm({ changeAccessPassword: '', newPassword: '', confirmPassword: '' });


  const handleSelectInvestment = (investmentId: number) => {
    const investment = savedInvestmentsData?.find((inv: any) => inv.id === investmentId);
    if (investment) {
      setSelectedInvestment(investment);
      setScheduleEnabled(investment.isScheduled || false);
      setScheduleTime(investment.scheduledTime || '06:00');
      setScheduleEmail(investment.recipientEmail || '');
    }
  };

  const handleSaveSchedule = async () => {
    if (!selectedInvestment || !scheduleEmail || !scheduleTime) {
      toast.error('Uzupełnij wszystkie pola');
      return;
    }

    setSavingSchedule(true);
    try {
      await updateScheduleMutation.mutateAsync({
        investmentId: selectedInvestment.id,
        isScheduled: scheduleEnabled,
        scheduledTime: scheduleTime,
        recipientEmail: scheduleEmail,
      });
      toast.success('Harmonogram wysyłki zapisany!');
    } catch (error) {
      toast.error('Błąd podczas zapisywania harmonogramu');
      console.error(error);
    } finally {
      setSavingSchedule(false);
    }
  };

      toast.success('Hasło zmienione pomyślnie!');
    },
    onError: (error) => {
      toast.error(error.message || 'Błąd zmiany hasła');
    },
  });

  const handleScraperLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    loginMutation.mutate({ password: scraperPassword });
  };
  
  const handleScraperLogout = async () => {
    logoutMutation.mutate();
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (changePasswordForm.newPassword !== changePasswordForm.confirmPassword) {
      toast.error('Hasła nie są identyczne');
      return;
    }
    if (changePasswordForm.newPassword.length < 4) {
      toast.error('Hasło musi mieć co najmniej 4 znaki');
      return;
    }
    changePasswordMutation.mutate(changePasswordForm);
  };

  const stats = result?.apartments ? {
    total: result.apartments.filter(apt => apt.status !== 'nieznane').length,
    avgPrice: (() => {
      const filtered = result.apartments.filter(apt => apt.status !== 'nieznane');
      return filtered.length > 0 ? Math.round(filtered.reduce((sum, apt) => sum + apt.price_total, 0) / filtered.length) : 0;
    })(),
    avgArea: (() => {
      const filtered = result.apartments.filter(apt => apt.status !== 'nieznane');
      return filtered.length > 0 ? Math.round(filtered.reduce((sum, apt) => sum + apt.area_usable, 0) / filtered.length * 10) / 10 : 0;
    })(),
    available: result.apartments.filter(apt => apt.status === 'dostępne' && apt.status !== 'nieznane').length
  } : null;

  // Show loading if checking auth
  if (checkingAuth) {

  const handleSaveSchedule = async () => {
    if (!selectedInvestment || !scheduleEmail || !scheduleTime) {
      toast.error('Uzupełnij wszystkie pola');
      return;
    }

    setSavingSchedule(true);
    try {
      await updateScheduleMutation.mutateAsync({
        investmentId: selectedInvestment.id,
        isScheduled: scheduleEnabled,
        scheduledTime: scheduleTime,
        recipientEmail: scheduleEmail,
      });
      toast.success('Harmonogram wysyłki zapisany!');
    } catch (error) {
      toast.error('Błąd podczas zapisywania harmonogramu');
      console.error(error);
    } finally {
      setSavingSchedule(false);
    }
  };


  return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 flex items-center justify-center">
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader>
            <CardTitle>ROBYG Scraper</CardTitle>
            <CardDescription>Ładowanie...</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }
  
  // Show login form if not authenticated
  if (!scraperAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-6 w-6 text-blue-600" />
              ROBYG
            </CardTitle>
            <CardDescription>Zaloguj się aby uzyskać dostęp</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleScraperLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">Hasło</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Wpisz hasło"
                  value={scraperPassword}
                  onChange={(e) => setScraperPassword(e.target.value)}
                  autoFocus
                />
              </div>
              <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700">
                Zaloguj się
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100">
      {/* Header */}
      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Building2 className="h-8 w-8 text-blue-600" />
              <div>
                <h1 className="text-2xl font-bold text-slate-900">ROBYG</h1>
                <p className="text-sm text-slate-600">Pobierz pełną ofertę mieszkań, parkingów i komórek</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => setShowChangePasswordDialog(true)} variant="outline" size="sm">
                Zmień hasło
              </Button>
              <Button onClick={handleScraperLogout} variant="outline" size="sm">
                Wyloguj się
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="container py-8">
        {/* Input Section */}
        <Card className="mb-8 shadow-lg border-blue-100">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-blue-600" />
              Wybierz inwestycję
            </CardTitle>
            <CardDescription>
              Wklej URL strony z inwestycją ROBYG (np. https://robyg.pl/gdansk/inwestycje/nazwa-inwestycji)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Saved investments dropdown */}
            {savedInvestments.length > 0 && (
              <div className="space-y-2">
                <Label>Zapisane inwestycje</Label>
                <Select value={url} onValueChange={handleSelectSavedInvestment}>
                  <SelectTrigger>
                    <SelectValue placeholder="Wybierz zapisaną inwestycję..." />
                  </SelectTrigger>
                  <SelectContent>
                    {savedInvestments.map((inv) => (
                      <SelectItem key={inv.id} value={inv.url}>
                        {inv.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* URL input */}
            <div className="space-y-2">
              <Label htmlFor="url">URL Inwestycji</Label>
              <Input
                id="url"
                type="url"
                placeholder="https://robyg.pl/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={loading}
              />
            </div>

            {/* Action buttons */}
            <div className="flex gap-2">
              <Button 
                onClick={handleScrape} 
                disabled={loading}
                className="flex-1 bg-blue-600 hover:bg-blue-700"
                size="lg"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Pobieranie danych...
                  </>
                ) : (
                  <>
                    <Download className="mr-2 h-4 w-4" />
                    Pobierz ofertę
                  </>
                )}
              </Button>

              {!isUrlSaved && (
                <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="lg">
                      <Save className="mr-2 h-4 w-4" />
                      Zapisz
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Zapisz inwestycję</DialogTitle>
                      <DialogDescription>
                        Wpisz nazwę dla tej inwestycji
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <Input
                        placeholder="Nazwa inwestycji"
                        value={investmentName}
                        onChange={(e) => setInvestmentName(e.target.value)}
                      />
                      <Button 
                        onClick={handleSaveInvestment}
                        className="w-full bg-blue-600 hover:bg-blue-700"
                      >
                        Zapisz inwestycję
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>

            {/* My investments section */}
            {savedInvestments.length > 0 && (
              <div className="border-t pt-4">
                <button
                  onClick={() => setShowMyInvestments(!showMyInvestments)}
                  className="flex items-center justify-between w-full p-2 hover:bg-slate-50 rounded"
                >
                  <span className="font-medium">Moje inwestycje ({savedInvestments.length})</span>
                  <span className={`transform transition-transform ${showMyInvestments ? 'rotate-180' : ''}`}>▼</span>
                </button>
                {showMyInvestments && (
                  <div className="p-4 border-t border-slate-200 space-y-3">
                    {savedInvestments.map((inv) => (
                      <div key={inv.id} className="p-3 bg-white rounded border border-slate-200 space-y-2">
                        {editingId === inv.id && !editingBuildingRuleOnly ? (
                          // Edit name and URL
                          <div className="space-y-2">
                            <Input
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              placeholder="Nazwa"
                            />
                            <Input
                              value={editingUrl}
                              onChange={(e) => setEditingUrl(e.target.value)}
                              placeholder="URL"
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                onClick={() => handleUpdateInvestment(inv.id)}
                                className="bg-green-600 hover:bg-green-700"
                              >
                                Zapisz
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingId(null)}
                              >
                                Anuluj
                              </Button>
                            </div>
                          </div>
                        ) : editingId === inv.id && editingBuildingRuleOnly ? (
                          // Edit building rule only
                          <div className="space-y-2">
                            <Label className="text-sm">Reguła ekstrakcji budynku</Label>
                            <Select value={editingBuildingRule} onValueChange={setEditingBuildingRule}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {BUILDING_RULES.map((rule) => (
                                  <SelectItem key={rule.value} value={rule.value}>
                                    {rule.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            
                            {/* Preview */}
                            {result?.apartments && result.apartments.length > 0 && (
                              <div className="text-xs text-slate-600 p-2 bg-slate-50 rounded">
                                <p className="font-medium">Podgląd:</p>
                                <p>{result.apartments[0].number} → {extractBuilding(result.apartments[0].number, editingBuildingRule)}</p>
                              </div>
                            )}

                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                onClick={() => handleUpdateBuildingRule(inv.id)}
                                className="bg-green-600 hover:bg-green-700"
                              >
                                Zapisz
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingBuildingRuleOnly(false);
                                }}
                              >
                                Anuluj
                              </Button>
                            </div>
                          </div>
                        ) : (
                          // View mode
                          <>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm">{inv.name}</p>
                              <p className="text-xs text-slate-500 truncate">{inv.url}</p>
                              <p className="text-xs text-slate-500 mt-1">
                                Reguła budynku: <span className="font-medium">{inv.buildingRule || 'dot_1'}</span>
                              </p>
                            </div>
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingId(inv.id);
                                  setEditingName(inv.name);
                                  setEditingUrl(inv.url);
                                  setEditingBuildingRuleOnly(false);
                                }}
                                title="Edytuj nazwę i URL"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingId(inv.id);
                                  setEditingBuildingRule(inv.buildingRule || 'dot_1');
                                  setEditingBuildingRuleOnly(true);
                                }}
                                title="Edytuj regułę budynku"
                              >
                                <Building2 className="h-4 w-4" />
                              </Button>
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    title="Harmonogram wysyłki"
                                  >
                                    <TrendingUp className="h-4 w-4" />
                                  </Button>
                                </DialogTrigger>
                                <DialogContent>
                                  <DialogHeader>
                                    <DialogTitle>Harmonogram wysyłki - {inv.name}</DialogTitle>
                                    <DialogDescription>
                                      Ustaw godzinę pobrania oferty i adres email do wysyłki
                                    </DialogDescription>
                                  </DialogHeader>
                                  <div className="space-y-4">
                                    <div className="space-y-2">
                                      <Label htmlFor="schedule-time-{inv.id}">Godzina pobrania (HH:mm)</Label>
                                      <Input
                                        id="schedule-time-{inv.id}"
                                        type="time"
                                        defaultValue={inv.scheduledTime || '06:00'}
                                        onChange={(e) => {
                                          setScheduleTime(e.target.value);
                                          setSelectedInvestment(inv);
                                        }}
                                      />
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor="schedule-email-{inv.id}">Adres email do wysyłki</Label>
                                      <Input
                                        id="schedule-email-{inv.id}"
                                        type="email"
                                        placeholder="recipient@example.com"
                                        defaultValue={inv.recipientEmail || ''}
                                        onChange={(e) => {
                                          setScheduleEmail(e.target.value);
                                          setSelectedInvestment(inv);
                                        }}
                                      />
                                    </div>
                                    <div className="flex gap-2">
                                      <Button
                                        onClick={() => {
                                          if (scheduleEmail && scheduleTime) {
                                            updateScheduleMutation.mutate({
                                              investmentId: inv.id,
                                              isScheduled: true,
                                              scheduledTime: scheduleTime,
                                              recipientEmail: scheduleEmail,
                                            });
                                          } else {
                                            toast.error('Uzupełnij wszystkie pola');
                                          }
                                        }}
                                        className="flex-1 bg-blue-600 hover:bg-blue-700"
                                      >
                                        Zapisz harmonogram
                                      </Button>
                                      <Button
                                        onClick={() => {
                                          if (scheduleEmail) {
                                            sendEmailNowMutation.mutate({
                                              investmentId: inv.id,
                                              recipientEmail: scheduleEmail,
                                            });
                                          } else {
                                            toast.error('Wpisz adres email');
                                          }
                                        }}
                                        className="flex-1 bg-green-600 hover:bg-green-700"
                                      >
                                        Wyślij teraz
                                      </Button>
                                    </div>
                                  </div>
                                </DialogContent>
                              </Dialog>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeleteInvestment(inv.id)}
                              >
                                <Trash2 className="h-4 w-4 text-red-600" />
                              </Button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Results */}
        {result && result.success && (
          <div className="space-y-6">
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="shadow-md">
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <div className="text-3xl font-bold text-blue-600">{stats.total}</div>
                      <div className="text-sm text-slate-600 mt-1">Mieszkań</div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="shadow-md">
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <div className="text-3xl font-bold text-green-600">{stats.available}</div>
                      <div className="text-sm text-slate-600 mt-1">Dostępnych</div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="shadow-md">
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-slate-700">{stats.avgArea} m²</div>
                      <div className="text-sm text-slate-600 mt-1">Średnia powierzchnia</div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="shadow-md">
                  <CardContent className="pt-6">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-slate-700">{stats.avgPrice.toLocaleString('pl-PL')} zł</div>
                      <div className="text-sm text-slate-600 mt-1">Średnia cena</div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Tabs */}
            <Card className="shadow-lg">
              <CardHeader>
                <div className="flex gap-2">
                  <Button
                    variant={activeTab === 'apartments' ? 'default' : 'outline'}
                    onClick={() => setActiveTab('apartments')}
                    className="flex items-center gap-2"
                  >
                    <HomeIcon className="h-4 w-4" />
                    Mieszkania ({result.apartments.filter(apt => apt.status === 'dostępne').length})
                  </Button>
                  <Button
                    variant={activeTab === 'parkings' ? 'default' : 'outline'}
                    onClick={() => setActiveTab('parkings')}
                    className="flex items-center gap-2"
                  >
                    <ParkingCircle className="h-4 w-4" />
                    Parkingowe ({parkings.filter(p => p.status === 'dostępne' && p.status !== 'nieznane').length})
                  </Button>
                  <Button
                    variant={activeTab === 'storages' ? 'default' : 'outline'}
                    onClick={() => setActiveTab('storages')}
                    className="flex items-center gap-2"
                  >
                    <Box className="h-4 w-4" />
                    Komórki ({storages.filter(s => s.status === 'dostępne' && s.status !== 'nieznane').length})
                  </Button>
                </div>
              </CardHeader>

              <CardContent>
                {/* Download buttons */}
                <div className="mb-4 flex gap-2 flex-wrap">
                  {activeTab === 'apartments' && (
                    <>
                      <Button 
                        onClick={handleScrapePdfs} 
                        disabled={pdfLoading}
                        variant="outline"
                      >
                        {pdfLoading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Pobieranie planów...
                          </>
                        ) : (
                          <>
                            <Download className="mr-2 h-4 w-4" />
                            Pobierz plany PDF
                          </>
                        )}
                      </Button>
                      <Button 
                        onClick={downloadExcel}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Pobierz Excel
                      </Button>
                      <Button 
                        onClick={downloadExcelTemplate}
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Pobierz Excel - Aktualizacja Cennika
                      </Button>
                      <Button 
                        onClick={downloadExcelPromotions}
                        className="bg-purple-600 hover:bg-purple-700"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Pobierz Excel - Promocje
                      </Button>
                    </>
                  )}
                  {activeTab === 'parkings' && (
                    <Button 
                      onClick={handleScrapeParkings} 
                      disabled={parkingLoading}
                      variant="outline"
                    >
                      {parkingLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Pobieranie...
                        </>
                      ) : (
                        <>
                          <Download className="mr-2 h-4 w-4" />
                          Pobierz parkingowe
                        </>
                      )}
                    </Button>
                  )}
                  {activeTab === 'storages' && (
                    <Button 
                      onClick={handleScrapeStorages} 
                      disabled={storageLoading}
                      variant="outline"
                    >
                      {storageLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Pobieranie...
                        </>
                      ) : (
                        <>
                          <Download className="mr-2 h-4 w-4" />
                          Pobierz komórki
                        </>
                      )}
                    </Button>
                  )}
                </div>

                {/* Apartments table */}
                {activeTab === 'apartments' && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2 font-semibold cursor-pointer hover:bg-gray-100" onClick={() => setSortConfig({key: 'number', direction: sortConfig.key === 'number' && sortConfig.direction === 'asc' ? 'desc' : 'asc'})}>Numer {sortConfig.key === 'number' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-right p-2 font-semibold cursor-pointer hover:bg-gray-100" onClick={() => setSortConfig({key: 'area', direction: sortConfig.key === 'area' && sortConfig.direction === 'asc' ? 'desc' : 'asc'})}>Powierzchnia {sortConfig.key === 'area' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-center p-2 font-semibold cursor-pointer hover:bg-gray-100" onClick={() => setSortConfig({key: 'floor', direction: sortConfig.key === 'floor' && sortConfig.direction === 'asc' ? 'desc' : 'asc'})}>Piętro {sortConfig.key === 'floor' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-center p-2 font-semibold cursor-pointer hover:bg-gray-100" onClick={() => setSortConfig({key: 'rooms', direction: sortConfig.key === 'rooms' && sortConfig.direction === 'asc' ? 'desc' : 'asc'})}>Pokoje {sortConfig.key === 'rooms' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-right p-2 font-semibold cursor-pointer hover:bg-gray-100" onClick={() => setSortConfig({key: 'price', direction: sortConfig.key === 'price' && sortConfig.direction === 'asc' ? 'desc' : 'asc'})}>Cena {sortConfig.key === 'price' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-right p-2 font-semibold cursor-pointer hover:bg-gray-100" onClick={() => setSortConfig({key: 'promo', direction: sortConfig.key === 'promo' && sortConfig.direction === 'asc' ? 'desc' : 'asc'})}>Cena promocyjna {sortConfig.key === 'promo' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-center p-2 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.apartments.filter(apt => apt.status === 'dostępne').sort((a, b) => {
                          let aVal, bVal;
                          switch(sortConfig.key) {
                            case 'number':
                              aVal = a.number || '';
                              bVal = b.number || '';
                              break;
                            case 'area':
                              aVal = a.area_usable || 0;
                              bVal = b.area_usable || 0;
                              break;
                            case 'floor':
                              aVal = a.floor || 0;
                              bVal = b.floor || 0;
                              break;
                            case 'rooms':
                              aVal = a.rooms || 0;
                              bVal = b.rooms || 0;
                              break;
                            case 'price':
                              aVal = (a.price_lowest_30days && a.price_lowest_30days > a.price_total) ? a.price_lowest_30days : a.price_total;
                              bVal = (b.price_lowest_30days && b.price_lowest_30days > b.price_total) ? b.price_lowest_30days : b.price_total;
                              break;
                            case 'promo':
                              aVal = (a.price_lowest_30days && a.price_lowest_30days > a.price_total) ? a.price_total : 0;
                              bVal = (b.price_lowest_30days && b.price_lowest_30days > b.price_total) ? b.price_total : 0;
                              break;
                            default:
                              return 0;
                          }
                          if (sortConfig.direction === 'asc') {
                            return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
                          } else {
                            return aVal < bVal ? 1 : aVal > bVal ? -1 : 0;
                          }
                        }).map((apt, idx) => {
                          const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
                          const mainPrice = hasPromotion ? apt.price_lowest_30days : apt.price_total;
                          const promoPrice = hasPromotion ? apt.price_total : null;

                          return (
                            <tr key={idx} className="border-b hover:bg-slate-50">
                              <td className="p-2">
                                <a href={apt.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                                  {apt.number}
                                </a>
                              </td>
                              <td className="text-right p-2">{(apt.area_usable || 0).toFixed(2)} m²</td>
                              <td className="text-center p-2">{apt.floor}</td>
                              <td className="text-center p-2">{apt.rooms}</td>
                              <td className="text-right p-2">{mainPrice?.toLocaleString('pl-PL')} zł</td>
                              <td className="text-right p-2">
                                {promoPrice ? (
                                  <span className="text-red-600 font-medium">{promoPrice.toLocaleString('pl-PL')} zł</span>
                                ) : (
                                  '-'
                                )}
                              </td>
                              <td className="text-center p-2">
                                <span className={`px-2 py-1 rounded-full text-xs ${
                                  apt.status === 'dostępne' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                                }`}>
                                  {apt.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Parkings table */}
                {activeTab === 'parkings' && parkings.filter(p => p.status === 'dostępne' && p.status !== 'nieznane').length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'number', direction: sc.key === 'number' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Numer {sortConfig.key === 'number' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-right p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'price', direction: sc.key === 'price' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Cena {sortConfig.key === 'price' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-center p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'status', direction: sc.key === 'status' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Status {sortConfig.key === 'status' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parkings.filter(p => p.status === 'dostępne' && p.status !== 'nieznane').sort((a, b) => {
                          let aVal: any = a.number;
                          let bVal: any = b.number;
                          if (sortConfig.key === 'price') {
                            aVal = a.price_total || 0;
                            bVal = b.price_total || 0;
                          } else if (sortConfig.key === 'status') {
                            aVal = a.status;
                            bVal = b.status;
                          }
                          if (typeof aVal === 'string') aVal = aVal.toLowerCase();
                          if (typeof bVal === 'string') bVal = bVal.toLowerCase();
                          if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
                          if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
                          return 0;
                        }).map((parking, idx) => (
                          <tr key={idx} className="border-b hover:bg-slate-50">
                            <td className="p-2">{parking.number}</td>
                            <td className="text-right p-2">{parking.price_total?.toLocaleString('pl-PL')} zł</td>
                            <td className="text-center p-2">
                              <span className={`px-2 py-1 rounded-full text-xs ${
                                parking.status === 'dostępne' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                              }`}>
                                {parking.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Storages table */}
                {activeTab === 'storages' && storages.filter(s => s.status === 'dostępne' && s.status !== 'nieznane').length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'number', direction: sc.key === 'number' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Numer {sortConfig.key === 'number' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-right p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'area', direction: sc.key === 'area' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Powierzchnia {sortConfig.key === 'area' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-right p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'price', direction: sc.key === 'price' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Cena {sortConfig.key === 'price' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-right p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'pricePerM2', direction: sc.key === 'pricePerM2' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Cena/m² {sortConfig.key === 'pricePerM2' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                          <th className="text-center p-2 font-semibold cursor-pointer hover:bg-slate-100" onClick={() => setSortConfig(sc => ({key: 'status', direction: sc.key === 'status' && sc.direction === 'asc' ? 'desc' : 'asc'}))}>Status {sortConfig.key === 'status' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {storages.filter(s => s.status === 'dostępne' && s.status !== 'nieznane').sort((a, b) => {
                          let aVal: any = a.number;
                          let bVal: any = b.number;
                          if (sortConfig.key === 'area') {
                            aVal = a.area_usable || 0;
                            bVal = b.area_usable || 0;
                          } else if (sortConfig.key === 'price') {
                            aVal = a.price_total || 0;
                            bVal = b.price_total || 0;
                          } else if (sortConfig.key === 'pricePerM2') {
                            aVal = a.price_per_m2 || 0;
                            bVal = b.price_per_m2 || 0;
                          } else if (sortConfig.key === 'status') {
                            aVal = a.status;
                            bVal = b.status;
                          }
                          if (typeof aVal === 'string') aVal = aVal.toLowerCase();
                          if (typeof bVal === 'string') bVal = bVal.toLowerCase();
                          if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
                          if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
                          return 0;
                        }).map((storage, idx) => (
                          <tr key={idx} className="border-b hover:bg-slate-50">
                            <td className="p-2">{storage.number}</td>
                            <td className="text-right p-2">{storage.area_usable} m²</td>
                            <td className="text-right p-2">{storage.price_total?.toLocaleString('pl-PL')} zł</td>
                            <td className="text-right p-2">{storage.price_per_m2?.toLocaleString('pl-PL')} zł</td>
                            <td className="text-center p-2">
                              <span className={`px-2 py-1 rounded-full text-xs ${
                                storage.status === 'dostępne' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                              }`}>
                                {storage.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Empty states */}
                {activeTab === 'parkings' && parkings.length === 0 && (
                  <div className="text-center py-8 text-slate-500">
                    Brak miejsc postojowych w tej inwestycji
                  </div>
                )}
                {activeTab === 'storages' && storages.length === 0 && (
                  <div className="text-center py-8 text-slate-500">
                    Brak komórek w tej inwestycji
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* Change Password Dialog */}
      <Dialog open={showChangePasswordDialog} onOpenChange={setShowChangePasswordDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Zmień hasło</DialogTitle>
            <DialogDescription>
              Wpisz hasło dostępu do zmiany oraz nowe hasło
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="changeAccess">Hasło dostępu do zmiany</Label>
              <Input
                id="changeAccess"
                type="password"
                placeholder="Wpisz hasło dostępu do zmiany"
                value={changePasswordForm.changeAccessPassword}
                onChange={(e) => setChangePasswordForm({
                  ...changePasswordForm,
                  changeAccessPassword: e.target.value
                })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">Nowe hasło</Label>
              <Input
                id="newPassword"
                type="password"
                placeholder="Wpisz nowe hasło"
                value={changePasswordForm.newPassword}
                onChange={(e) => setChangePasswordForm({
                  ...changePasswordForm,
                  newPassword: e.target.value
                })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Potwierdź nowe hasło</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Potwierdź nowe hasło"
                value={changePasswordForm.confirmPassword}
                onChange={(e) => setChangePasswordForm({
                  ...changePasswordForm,
                  confirmPassword: e.target.value
                })}
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowChangePasswordDialog(false)}
              >
                Anuluj
              </Button>
              <Button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700"
                disabled={changePasswordMutation.isPending}
              >
                {changePasswordMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Zmiana...
                  </>
                ) : (
                  'Zmień hasło'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    
    </div>
  );
}
