import React from 'react';
import { AppTheme, CalculationResult, ProjectParams } from '../types';
import { Stage8OfferContractWorkspace } from './Stage8OfferContract/Stage8OfferContractWorkspace';

interface ContractTabProps {
  params: ProjectParams;
  results: CalculationResult;
  onUpdateParam?: (key: keyof ProjectParams, value: any) => void;
  onUpdateAllParams?: (partial: Partial<ProjectParams>) => void;
  theme?: AppTheme;
}

export const ContractTab: React.FC<ContractTabProps> = ({
  params,
  results,
  onUpdateParam,
  onUpdateAllParams,
  theme = 'light',
}) => {
  return (
    <Stage8OfferContractWorkspace
      params={params}
      results={results}
      onUpdateParam={onUpdateParam}
      onUpdateAllParams={onUpdateAllParams}
      theme={theme}
      activeSection="contract"
    />
  );
};
