"use client";

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface QuoteResponse {
  message: string;
  quote: any;
  extractedFields?: {
    found: string[];
    missing: string[];
    confidence: number;
  };
  chainOfThought?: {
    step: number;
    action: string;
    result: string;
    timestamp: string;
  }[];
}

interface QuoteAgentInputProps {
  onQuoteCreated?: (quoteData: any) => void;
}

export function QuoteAgentInput({ onQuoteCreated }: QuoteAgentInputProps) {
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<QuoteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visibleSteps, setVisibleSteps] = useState<number[]>([]);
  const [isProcessingSteps, setIsProcessingSteps] = useState(false);

  // Function to progressively show chain of thought steps
  const showChainOfThoughtProgressively = async (chainOfThought: QuoteResponse['chainOfThought']) => {
    if (!chainOfThought) return;
    
    setIsProcessingSteps(true);
    setVisibleSteps([]);
    
    for (let i = 0; i < chainOfThought.length; i++) {
      const delay = Math.random() * 2000 + 1500;
      await new Promise(resolve => setTimeout(resolve, delay));
      setVisibleSteps(prev => [...prev, i]);
    }
    
    setIsProcessingSteps(false);
  };

  const handleSubmit = async () => {
    if (!inputText.trim()) {
      setError('Please enter some text to process');
      return;
    }

    setIsLoading(true);
    setError(null);
    setResult(null);
    setVisibleSteps([]);
    setIsProcessingSteps(false);

    try {
      const response = await fetch('/api/new-quote', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          natural_language_input: inputText,
          mode: 'agent_processing'
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to process quote');
      }

      setResult(data);
      
      if (data.chainOfThought) {
        await showChainOfThoughtProgressively(data.chainOfThought);
      }
      
      if (onQuoteCreated && data.quote) {
        onQuoteCreated(data.quote);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Input Card */}
      <Card className="border-border/50 shadow-sm">
        <CardContent className="p-6 space-y-5">
          {/* Input Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="quote-input" className="text-sm font-medium text-foreground">
                Describe your quote opportunity
              </label>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI-powered extraction</span>
              </div>
            </div>
            <textarea
              id="quote-input"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Example: We have a new business opportunity with Acme Corp. They need 100 security licenses at $500 each with a 10% discount. The deal is worth $45,000 and should close by December 31st, 2024. John Smith is handling this enterprise deal."
              className="w-full min-h-[140px] p-4 text-sm bg-background border border-input rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-all placeholder:text-muted-foreground/60"
              disabled={isLoading}
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Press Enter to submit or Shift + Enter for new line</span>
              <span>{inputText.length} characters</span>
            </div>
          </div>
          
          {/* Submit Button */}
          <Button 
            onClick={handleSubmit} 
            disabled={isLoading || !inputText.trim()}
            className="w-full h-11 font-medium"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing quote...
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Generate Quote
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Error Message */}
      {error && (
        <Alert variant="destructive" className="border-destructive/50">
          <AlertDescription className="text-sm">{error}</AlertDescription>
        </Alert>
      )}

      {/* Processing Steps */}
      {result && result.chainOfThought && (
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-6">
            <div className="space-y-4">
              {/* Processing Header */}
              <div className="flex items-center justify-between pb-3 border-b border-border/50">
                <h3 className="text-sm font-medium text-foreground">AI Processing Steps</h3>
                {isProcessingSteps && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{visibleSteps.length} of {result.chainOfThought.length}</span>
                  </div>
                )}
              </div>

              {/* Thinking Indicator */}
              {isProcessingSteps && visibleSteps.length < result.chainOfThought.length && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground animate-pulse py-2">
                  <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-bounce"></div>
                    <div className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-bounce" style={{animationDelay: '0.1s'}}></div>
                    <div className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                  </div>
                  <span className="text-xs">Analyzing...</span>
                </div>
              )}
              
              {/* Steps List */}
              <div className="space-y-3">
                {result.chainOfThought.map((step, index) => {
                  const isVisible = visibleSteps.includes(index);
                  if (!isVisible) return null;
                  
                  return (
                    <div 
                      key={index} 
                      className="flex items-start gap-3 p-4 bg-muted/30 border border-border/40 rounded-lg animate-in slide-in-from-left-2 fade-in duration-500"
                    >
                      <div className="flex-shrink-0 w-7 h-7 bg-primary/10 text-primary rounded-full flex items-center justify-center text-xs font-semibold">
                        {step.step}
                      </div>
                      <div className="flex-1 space-y-1 pt-0.5">
                        <p className="text-sm font-medium text-foreground">
                          {step.action}
                        </p>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {step.result}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Success Message */}
              {!isProcessingSteps && visibleSteps.length === result.chainOfThought.length && (
                <div className="flex items-center gap-2 text-sm text-success pt-2">
                  <div className="h-1.5 w-1.5 bg-success rounded-full"></div>
                  <span className="font-medium">Quote generated successfully</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
