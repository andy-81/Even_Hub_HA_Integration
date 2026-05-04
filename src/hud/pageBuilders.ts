import {
  CreateStartUpPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk';
import type { EvenAppBridge } from '../sdk';
import { HUD } from './theme';
import { logger } from '../util/logger';

const TEXT_CONTAINER_ID = 1;
const TEXT_CONTAINER_NAME = 'main';

export interface TextPage {
  title?: string;
  lines: string[];
}

export interface ListPage {
  title?: string;
  items: { primary: string; secondary?: string }[];
}

class PageRenderer {
  private created = false;
  private creating: Promise<void> | null = null;

  async ensureContainer(bridge: EvenAppBridge): Promise<void> {
    if (this.created) return;
    if (this.creating) return this.creating;
    this.creating = (async () => {
      const text = new TextContainerProperty({
        xPosition: 0,
        yPosition: 0,
        width: HUD.width,
        height: HUD.height,
        paddingLength: 12,
        containerID: TEXT_CONTAINER_ID,
        containerName: TEXT_CONTAINER_NAME,
        isEventCapture: 1,
        content: '',
      });
      const page = new CreateStartUpPageContainer({
        containerTotalNum: 1,
        textObject: [text],
      });
      try {
        await bridge.createStartUpPageContainer(page);
        this.created = true;
      } catch (err) {
        logger.warn('createStartUpPageContainer failed', err);
        throw err;
      }
    })();
    try { await this.creating; } finally { this.creating = null; }
  }

  async setContent(bridge: EvenAppBridge, content: string): Promise<void> {
    await this.ensureContainer(bridge);
    const upgrade = new TextContainerUpgrade({
      containerID: TEXT_CONTAINER_ID,
      containerName: TEXT_CONTAINER_NAME,
      contentOffset: 0,
      contentLength: content.length,
      content,
    });
    try {
      await bridge.textContainerUpgrade(upgrade);
    } catch (err) {
      logger.warn('textContainerUpgrade failed', err);
    }
  }
}

const renderer = new PageRenderer();

function compose(page: TextPage): string {
  const out: string[] = [];
  if (page.title) out.push(page.title);
  out.push(...page.lines.slice(0, HUD.textLinesPerPage));
  return out.join('\n');
}

export function showText(bridge: EvenAppBridge, page: TextPage): void {
  void renderer.setContent(bridge, compose(page));
}

export function showList(bridge: EvenAppBridge, page: ListPage): void {
  const lines = page.items.slice(0, HUD.textLinesPerPage).map(i =>
    i.secondary ? `${i.primary.padEnd(20).slice(0, 20)} ${i.secondary}` : i.primary,
  );
  showText(bridge, { title: page.title, lines });
}
