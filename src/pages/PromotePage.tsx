import React from 'react';
import { Sparkles } from 'lucide-react';
import { PromoteGameForm } from '../components/PromoteGameForm';

export const PromotePage: React.FC = () => (
  <div className="mx-auto min-h-[65vh] max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
    <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1.5 text-xs font-bold text-violet-200">
      <Sparkles className="h-4 w-4" />PlayForge Hub
    </div>
    <PromoteGameForm />
  </div>
);

export default PromotePage;