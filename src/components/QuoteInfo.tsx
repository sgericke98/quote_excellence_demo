import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface InfoItem {
  label: string;
  value: string;
}

interface QuoteInfoProps {
  title: string;
  items: InfoItem[];
}

export const QuoteInfo = ({ title, items }: QuoteInfoProps) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4">
          {items.map((item, index) => (
            <div key={index} className="space-y-1">
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className="text-sm font-medium">{item.value}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
