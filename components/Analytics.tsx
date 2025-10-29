import { Card } from "@/components/ui/card";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface Quote {
  id: string;
  accountName: string;
  accountExecutive: string;
  opportunityType: string;
  totalValue: string;
  status: string;
  validationsPassed: number;
  totalValidations: number;
}

interface AnalyticsProps {
  quotes?: Quote[];
}

// Generate mock data for the last 30 days
const generateAnalyticsData = () => {
  const data = [];
  const today = new Date();
  
  for (let i = 29; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    
    const autoAccept = Math.floor(Math.random() * 15) + 5;
    const flagReview = Math.floor(Math.random() * 10) + 3;
    const autoFail = Math.floor(Math.random() * 8) + 2;
    
    data.push({
      date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      fullDate: date.toISOString().split('T')[0],
      autoAccept,
      flagReview,
      autoFail,
      total: autoAccept + flagReview + autoFail,
    });
  }
  
  return data;
};

const analyticsData = generateAnalyticsData();

const getTrend = (data: any[], key: string) => {
  const recent = data.slice(-7);
  const previous = data.slice(-14, -7);
  
  const recentAvg = recent.reduce((sum, item) => sum + item[key], 0) / recent.length;
  const previousAvg = previous.reduce((sum, item) => sum + item[key], 0) / previous.length;
  
  const change = ((recentAvg - previousAvg) / previousAvg) * 100;
  
  return {
    value: Math.abs(change).toFixed(1),
    isUp: change > 0,
    isFlat: Math.abs(change) < 5,
  };
};

export const Analytics = ({ quotes = [] }: AnalyticsProps) => {
  const autoAcceptTrend = getTrend(analyticsData, 'autoAccept');
  const flagReviewTrend = getTrend(analyticsData, 'flagReview');
  const autoFailTrend = getTrend(analyticsData, 'autoFail');
  
  const totalQuotes = analyticsData.reduce((sum, day) => sum + day.total, 0);
  const totalAutoAccept = analyticsData.reduce((sum, day) => sum + day.autoAccept, 0);
  const totalFlagReview = analyticsData.reduce((sum, day) => sum + day.flagReview, 0);
  const totalAutoFail = analyticsData.reduce((sum, day) => sum + day.autoFail, 0);

  // Calculate quotes by Account Executive
  const quotesByAE = quotes.reduce((acc, quote) => {
    if (!acc[quote.accountExecutive]) {
      acc[quote.accountExecutive] = {
        name: quote.accountExecutive,
        total: 0,
        autoAccept: 0,
        flagReview: 0,
        autoFail: 0,
      };
    }
    acc[quote.accountExecutive].total++;
    if (quote.status === 'auto-accept') acc[quote.accountExecutive].autoAccept++;
    if (quote.status === 'flag-review') acc[quote.accountExecutive].flagReview++;
    if (quote.status === 'auto-fail') acc[quote.accountExecutive].autoFail++;
    return acc;
  }, {} as Record<string, { name: string; total: number; autoAccept: number; flagReview: number; autoFail: number }>);

  const aeData = Object.values(quotesByAE).sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold mb-2">Quote Analytics</h2>
        <p className="text-muted-foreground">
          Last 30 days of quote validation performance
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-muted-foreground">Total Quotes</p>
          </div>
          <p className="text-3xl font-bold">{totalQuotes}</p>
          <p className="text-xs text-muted-foreground mt-1">Last 30 days</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-muted-foreground">Auto-Accept</p>
            {autoAcceptTrend.isFlat ? (
              <Minus className="h-4 w-4 text-muted-foreground" />
            ) : autoAcceptTrend.isUp ? (
              <TrendingUp className="h-4 w-4 text-success" />
            ) : (
              <TrendingDown className="h-4 w-4 text-destructive" />
            )}
          </div>
          <p className="text-3xl font-bold text-success">{totalAutoAccept}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {autoAcceptTrend.isFlat ? 'Stable' : `${autoAcceptTrend.value}% ${autoAcceptTrend.isUp ? 'increase' : 'decrease'}`}
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-muted-foreground">Flagged</p>
            {flagReviewTrend.isFlat ? (
              <Minus className="h-4 w-4 text-muted-foreground" />
            ) : flagReviewTrend.isUp ? (
              <TrendingUp className="h-4 w-4 text-warning" />
            ) : (
              <TrendingDown className="h-4 w-4 text-success" />
            )}
          </div>
          <p className="text-3xl font-bold text-warning">{totalFlagReview}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {flagReviewTrend.isFlat ? 'Stable' : `${flagReviewTrend.value}% ${flagReviewTrend.isUp ? 'increase' : 'decrease'}`}
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-muted-foreground">Auto-Fail</p>
            {autoFailTrend.isFlat ? (
              <Minus className="h-4 w-4 text-muted-foreground" />
            ) : autoFailTrend.isUp ? (
              <TrendingUp className="h-4 w-4 text-destructive" />
            ) : (
              <TrendingDown className="h-4 w-4 text-success" />
            )}
          </div>
          <p className="text-3xl font-bold text-destructive">{totalAutoFail}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {autoFailTrend.isFlat ? 'Stable' : `${autoFailTrend.value}% ${autoFailTrend.isUp ? 'increase' : 'decrease'}`}
          </p>
        </Card>
      </div>

      {/* Line Chart - Trends Over Time */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Quote Status Trends</h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={analyticsData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis 
              dataKey="date" 
              fontSize={12}
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis 
              fontSize={12}
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
            />
            <Legend />
            <Line 
              type="monotone" 
              dataKey="autoAccept" 
              stroke="hsl(var(--success))" 
              strokeWidth={2}
              name="Auto-Accept"
            />
            <Line 
              type="monotone" 
              dataKey="flagReview" 
              stroke="hsl(var(--warning))" 
              strokeWidth={2}
              name="Flag for Review"
            />
            <Line 
              type="monotone" 
              dataKey="autoFail" 
              stroke="hsl(var(--destructive))" 
              strokeWidth={2}
              name="Auto-Fail"
            />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      {/* Bar Chart - Daily Volume */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Daily Quote Volume</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={analyticsData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis 
              dataKey="date" 
              fontSize={12}
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis 
              fontSize={12}
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
            />
            <Legend />
            <Bar dataKey="autoAccept" stackId="a" fill="hsl(var(--success))" name="Auto-Accept" />
            <Bar dataKey="flagReview" stackId="a" fill="hsl(var(--warning))" name="Flag for Review" />
            <Bar dataKey="autoFail" stackId="a" fill="hsl(var(--destructive))" name="Auto-Fail" />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      {/* Bar Chart - Quotes by Account Executive */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Quote Volume by Account Executive</h3>
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={aeData} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis 
              type="number"
              fontSize={12}
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis 
              type="category"
              dataKey="name" 
              fontSize={11}
              width={120}
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
            />
            <Legend />
            <Bar dataKey="autoAccept" fill="hsl(var(--success))" name="Auto-Accept" />
            <Bar dataKey="flagReview" fill="hsl(var(--warning))" name="Flag for Review" />
            <Bar dataKey="autoFail" fill="hsl(var(--destructive))" name="Auto-Fail" />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
};
