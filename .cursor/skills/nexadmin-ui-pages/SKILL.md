---
name: nexadmin-ui-pages
description: Build NexAdmin UI pages following project design system. Use when creating or modifying pages in src/app/, building dashboard views, forms, tables, or when the user asks about NexAdmin UI patterns.
---

# NexAdmin UI Pages

## Checklist for Every Page

- [ ] Use shadcn/ui components (install via shadcn MCP if missing)
- [ ] Loading: skeleton placeholders (never spinners)
- [ ] Empty state: message + primary action button
- [ ] Error state: user-friendly message with retry/back action
- [ ] Icons: Lucide only
- [ ] No gradients, glassmorphism, or neon colors

## Color Palette

Use these exact values in Tailwind (extend theme or use arbitrary values):

| Token | Hex | Usage |
|-------|-----|-------|
| background | `#F5F0E8` | Page background |
| surface | `#FFFFFF` | Cards, modals, inputs |
| accent | `#2D3B2D` | Primary buttons, links, headers |
| hover | `#3D4F3D` | Button/link hover |
| secondary | `#6B6560` | Muted text |
| border | `#C5C0B6` | Borders, dividers |
| destructive | `#9B3B3B` | Errors, delete actions, validation messages |

```css
/* tailwind.config.ts - extend theme */
colors: {
  background: '#F5F0E8',
  surface: '#FFFFFF',
  accent: '#2D3B2D',
  'accent-hover': '#3D4F3D',
  muted: '#6B6560',
  border: '#C5C0B6',
  destructive: '#9B3B3B',
}
```

## Border Radius

- Inputs, buttons: `rounded-lg` (8px)
- Cards, modals: `rounded-xl` (12px)

## Tables

- Header: `bg-[#2D3B2D] text-white`
- Rows: alternating `bg-[#E8EDE5]` and `bg-white`
- Use shadcn `Table` component

```tsx
<Table>
  <TableHeader>
    <TableRow className="bg-[#2D3B2D] hover:bg-[#2D3B2D]">
      <TableHead className="text-white">Name</TableHead>
      ...
    </TableRow>
  </TableHeader>
  <TableBody>
    {data.map((row, i) => (
      <TableRow key={row.id} className={i % 2 === 0 ? 'bg-[#E8EDE5]' : 'bg-white'}>
        ...
      </TableRow>
    ))}
  </TableBody>
</Table>
```

## Forms

- Zod validation inline (use `react-hook-form` + `@hookform/resolver/zod`)
- Error messages: `text-[#9B3B3B]` or `text-destructive`
- Use shadcn `Form`, `Input`, `Label`, `Button`

```tsx
<FormField
  control={form.control}
  name="email"
  render={({ field }) => (
    <FormItem>
      <FormLabel>Email</FormLabel>
      <FormControl>
        <Input {...field} className="rounded-lg" />
      </FormControl>
      <FormMessage className="text-[#9B3B3B]" />
    </FormItem>
  )}
/>
```

## Loading State

Use shadcn `Skeleton`:

```tsx
{isLoading ? (
  <div className="space-y-4">
    <Skeleton className="h-10 w-full rounded-lg" />
    <Skeleton className="h-64 w-full rounded-xl" />
  </div>
) : (
  // content
)}
```

## Empty State

```tsx
{!isLoading && data.length === 0 && (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <p className="text-[#6B6560] mb-4">No items yet.</p>
    <Button className="bg-[#2D3B2D] hover:bg-[#3D4F3D] rounded-lg">
      Create first item
    </Button>
  </div>
)}
```

## Error State

```tsx
{error && (
  <div className="rounded-xl border border-[#C5C0B6] bg-white p-6 text-center">
    <p className="text-[#9B3B3B] mb-4">Something went wrong.</p>
    <Button variant="outline" onClick={retry}>Try again</Button>
  </div>
)}
```

## shadcn Components

Install missing components via shadcn MCP or CLI:

```
npx shadcn@latest add button input table form skeleton card
```

Never build custom components when shadcn has an equivalent.
