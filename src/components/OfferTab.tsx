import React from 'react';
import { AppTheme, CalculationResult, ProjectParams } from '../types';
import type { WorkbenchEvaluation } from './ProjectWorkbench/WorkbenchLiveSummary';
import {
  Stage8OfferContractWorkspace,
  Stage8TabId,
} from './Stage8OfferContract/Stage8OfferContractWorkspace';

type OfferMainViewId = 'prepare' | 'preview' | 'history';

interface OfferTabProps {
  params: ProjectParams;
  results: CalculationResult;
  onUpdateParam?: (key: keyof ProjectParams, val: any) => void;
  onUpdateAllParams?: (newParams: Partial<ProjectParams>) => void;
  onNavigateToSurec?: () => void;
  onSaveOffer?: (offerMeta: ProjectParams['offerMeta']) => boolean;
  onNavigateToContract?: () => void;
  onSelectWorkbenchStage?: (stage: number, focusFieldId?: string) => void;
  evaluation?: WorkbenchEvaluation;
  theme?: AppTheme;
  initialView?: OfferMainViewId;
}

function mapLegacyViewToStage8Tab(view?: OfferMainViewId): Stage8TabId {
  if (view === 'preview') return 'output';
  if (view === 'history') return 'tracking';
  return 'offer';
}

export const OfferTab: React.FC<OfferTabProps> = ({
  params,
  results,
  onUpdateParam,
  onUpdateAllParams,
  onNavigateToSurec,
  onSaveOffer,
  onSelectWorkbenchStage,
  evaluation,
  theme = 'light',
  initialView = 'prepare',
}) => {
  return (
    <Stage8OfferContractWorkspace
      params={params}
      results={results}
      onUpdateParam={onUpdateParam}
      onUpdateAllParams={onUpdateAllParams}
      onNavigateToSurec={onNavigateToSurec}
      onSaveOffer={onSaveOffer}
      onSelectWorkbenchStage={onSelectWorkbenchStage}
      evaluation={evaluation}
      theme={theme}
      activeSection={mapLegacyViewToStage8Tab(initialView)}
    />
  );
};
