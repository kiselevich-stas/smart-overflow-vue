# Как добавить пакет @smart-overflow/vue в репозиторий

## 1. Скопировать файлы

Скопируй папку `packages/vue` из этого архива в корень репозитория `smart-overflow`.

Должно получиться:

```text
smart-overflow/
  packages/
    vue/
      src/index.ts
      package.json
      tsconfig.json
      tsup.config.ts
      README.md
      LICENSE
```

## 2. Проверить версию core

```bash
npm view @smart-overflow/core version
```

Если опубликованная версия core не `0.1.1`, замени в `packages/vue/package.json` строку:

```json
"@smart-overflow/core": "^0.1.1"
```

на актуальную версию.

## 3. Установить зависимости

```bash
cd packages/vue
npm install
```

## 4. Проверить пакет

```bash
npm run check
npm pack --dry-run
```

## 5. Опубликовать в npm

```bash
npm publish --access public
```

## 6. Проверить публикацию

```bash
npm view @smart-overflow/vue
```

## 7. Использование

```bash
npm install @smart-overflow/core @smart-overflow/vue
```

```ts
import { useSmartOverflow } from '@smart-overflow/vue';
```
