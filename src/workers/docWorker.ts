import type { Language } from '../i18n/translations';
import { HeadingItem, OutputFileItem } from '../types/toc';
import { setRuntimeApiKey } from '../utils/llmTocService';
import { processPdfDocument } from '../utils/pdfProcessor';
import { processWordDocument } from '../utils/wordProcessor';

export interface WorkerTaskRequest {
  taskId: string;
  flow: 'A' | 'B';
  file: File;
  apiKey?: string;
  language?: Language;
}

export type WorkerResponse =
  | {
      type: 'progress';
      taskId: string;
      stepLabel: string;
      progress: number;
    }
  | {
      type: 'done';
      taskId: string;
      flow: 'A';
      baseName: string;
      headings: HeadingItem[];
      totalPages: number;
      outputs: OutputFileItem[];
      paragraphs: any[];
    }
  | {
      type: 'done';
      taskId: string;
      flow: 'B';
      baseName: string;
      headings: HeadingItem[];
      totalPages: number;
      hadExistingPageNumbers: boolean;
      outputs: OutputFileItem[];
      workingContentPdfBytes: ArrayBuffer | Uint8Array;
      warningMessage?: string;
    }
  | {
      type: 'error';
      taskId: string;
      errorMessage: string;
    };

self.onmessage = async (e: MessageEvent<WorkerTaskRequest>) => {
  const { taskId, flow, file, apiKey, language = 'vi' } = e.data;
  setRuntimeApiKey(apiKey);

  try {
    if (flow === 'A') {
      const result = await processWordDocument(
        file,
        (stepLabel, progress) => {
          const msg: WorkerResponse = {
            type: 'progress',
            taskId,
            stepLabel,
            progress,
          };
          self.postMessage(msg);
        },
        language
      );

      const doneMsg: WorkerResponse = {
        type: 'done',
        taskId,
        flow: 'A',
        baseName: result.baseName,
        headings: result.headings,
        totalPages: result.totalPages,
        outputs: result.outputs,
        paragraphs: result.paragraphs,
      };
      self.postMessage(doneMsg);
    } else {
      const result = await processPdfDocument(
        file,
        (stepLabel, progress) => {
          const msg: WorkerResponse = {
            type: 'progress',
            taskId,
            stepLabel,
            progress,
          };
          self.postMessage(msg);
        },
        language
      );

      const doneMsg: WorkerResponse = {
        type: 'done',
        taskId,
        flow: 'B',
        baseName: result.baseName,
        headings: result.headings,
        totalPages: result.totalPages,
        hadExistingPageNumbers: result.hadExistingPageNumbers,
        outputs: result.outputs,
        workingContentPdfBytes: result.workingContentPdfBytes,
        warningMessage: result.warningMessage,
      };
      self.postMessage(doneMsg);
    }
  } catch (err) {
    const errorMsg: WorkerResponse = {
      type: 'error',
      taskId,
      errorMessage:
        err instanceof Error
          ? err.message
          : language === 'en'
            ? 'Unknown error while processing file.'
            : 'Lỗi không xác định khi xử lý tệp.',
    };
    self.postMessage(errorMsg);
  }
};
