// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { useState } from 'react'
import type { ColumnFiltersState, GroupingState } from '@tanstack/react-table'
import type { DataTableColumnDef } from '@/components/common/dataTableFeatures'
import { DataTable } from './DataTable'

interface Row {
  title: string
  startYear: number
  startMonth: number
  distance: number
  bike: string
}

const ROWS: Row[] = [
  { title: 'alpha', startYear: 2025, startMonth: 3, distance: 10, bike: 'Red' },
  { title: 'bravo', startYear: 2023, startMonth: 1, distance: 20, bike: 'Blue' },
  { title: 'charlie', startYear: 2025, startMonth: 1, distance: 30, bike: 'Red' },
  { title: 'delta', startYear: 2025, startMonth: 1, distance: 40, bike: 'Blue' },
]

// Mirrors tourColumns: numeric year/month opt out of aggregation, distance sums,
// and an actions column renders a button from the row's data.
const COLUMNS: DataTableColumnDef<Row>[] = [
  { accessorKey: 'title', header: 'Title', enableGrouping: false },
  { accessorKey: 'startYear', header: 'Year', enableGrouping: true, aggregationFn: undefined },
  { accessorKey: 'startMonth', header: 'Month', enableGrouping: true, aggregationFn: undefined },
  {
    accessorKey: 'distance',
    header: 'Distance',
    enableGrouping: false,
    aggregatedCell: (c) => `${c.getValue<number>()} km`,
    cell: (c) => `${c.getValue<number>()} km`,
  },
  { id: 'bike', header: 'Bike', accessorFn: (r) => r.bike, enableGrouping: true, filterFn: 'equalsString' },
  {
    id: 'actions',
    header: '',
    enableSorting: false,
    cell: ({ row }) => <button type="button">{`menu-${row.original.title}`}</button>,
  },
]

const Harness = ({
  initialGrouping = [],
  initialFilters = [],
}: {
  initialGrouping?: GroupingState
  initialFilters?: ColumnFiltersState
}) => {
  const [grouping, setGrouping] = useState<GroupingState>(initialGrouping)
  const [globalFilter, setGlobalFilter] = useState('')
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(initialFilters)
  return (
    <DataTable<Row>
      columns={COLUMNS}
      data={ROWS}
      grouping={grouping}
      onGroupingChange={setGrouping}
      globalFilter={globalFilter}
      onGlobalFilterChange={setGlobalFilter}
      columnFilters={columnFilters}
      onColumnFiltersChange={setColumnFilters}
      enableGrouping
    />
  )
}

const groupRows = () =>
  screen
    .getAllByRole('row')
    .filter((r) => (r.textContent ?? '').match(/[▶▼]/))

describe('DataTable grouping (react-table 9)', () => {
  it('sums distance on a year group row', () => {
    render(<Harness initialGrouping={['startYear']} />)
    const y2025 = groupRows().find((r) => r.textContent?.includes('2025'))!
    expect(y2025.textContent).toContain('80 km')
    const y2023 = groupRows().find((r) => r.textContent?.includes('2023'))!
    expect(y2023.textContent).toContain('20 km')
  })

  it('sums nested year → month groups to the same totals', () => {
    render(<Harness initialGrouping={['startYear', 'startMonth']} />)
    // Expand 2025 to reveal its month groups.
    fireEvent.click(within(groupRows().find((r) => r.textContent?.includes('2025'))!).getAllByRole('cell')[0])
    const jan = groupRows().find((r) => r.textContent?.startsWith('▶ 1 ('))!
    expect(jan.textContent).toContain('70 km')
    expect(groupRows().find((r) => r.textContent?.includes('2025'))!.textContent).toContain('80 km')
  })

  it('renders no leaf data or action button on group rows', () => {
    render(<Harness initialGrouping={['startYear']} />)
    expect(screen.queryByRole('button', { name: /^menu-/ })).toBeNull()
    for (const row of groupRows()) {
      for (const title of ['alpha', 'bravo', 'charlie', 'delta']) {
        expect(row.textContent).not.toContain(title)
      }
      expect(row.textContent).not.toMatch(/Red|Blue/)
    }
  })

  it('leaves year/month cells empty on a bike group row', () => {
    render(<Harness initialGrouping={['bike']} />)
    const red = groupRows().find((r) => r.textContent?.includes('Red'))!
    // Bike group header + distance sum only: no summed year (4050) or month.
    expect(red.textContent).toContain('40 km')
    expect(red.textContent).not.toContain('4050')
    expect(red.textContent).not.toContain('Mar')
    const cells = within(red).getAllByRole('cell')
    expect(cells[1].textContent).toBe('')
    expect(cells[2].textContent).toBe('')
  })

  it('applies the equalsString column filter', () => {
    render(<Harness initialFilters={[{ id: 'bike', value: 'Blue' }]} />)
    expect(screen.getByText('bravo')).toBeTruthy()
    expect(screen.getByText('delta')).toBeTruthy()
    expect(screen.queryByText('alpha')).toBeNull()
    expect(screen.queryByText('charlie')).toBeNull()
  })

  it('applies the global filter', () => {
    render(<Harness />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'charl' } })
    expect(screen.getByText('charlie')).toBeTruthy()
    expect(screen.queryByText('alpha')).toBeNull()
  })
})
