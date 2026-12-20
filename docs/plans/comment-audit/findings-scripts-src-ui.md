# Comment audit: scripts + src UI (area `scripts-src-ui`)

Scope: `scripts/**` (18 files) and in `src/`: `App.tsx`, `benign-errors.ts`, `vite-env.d.ts`, `components/`, `csv/`, `format/`, `styles/`, `layout/` (about 170 files with comments). I extracted every comment (string-aware, JSX and CSS included) and classified each one with the code around it. A, B and directives are complete. C and D per-file counts are approximate (within about 5%). A JSDoc block counts as one comment under its dominant part. Mixed blocks are noted (usually a C summary with D `@param` lines). `index.ts` barrels have no comments.

## Counts

### scripts

| file | A | B | C (refactor) | C-keep | D | total |
|---|---|---|---|---|---|---|
| check-links.ts | 0 | 0 | 0 | 6 | 1 | 7 |
| generate-rates-seed.ts | 1 | 0 | 0 | 1 | 1 | 3 |
| release-flow/changelog.ts | 0 | 0 | 1 | 6 | 2 | 9 |
| release-flow/check.ts | 2 | 0 | 0 | 6 | 5 | 13 |
| release-flow/cli.ts | 1 | 0 | 0 | 4 | 0 | 5 |
| release-flow/context.ts | 1 | 0 | 0 | 5 | 3 | 9 |
| release-flow/dev-database.ts | 2 | 0 | 0 | 9 | 1 | 12 |
| release-flow/drizzle.ts | 1 | 0 | 1 | 1 | 1 | 4 |
| release-flow/git.ts | 5 | 0 | 0 | 9 | 8 | 22 |
| release-flow/github.ts | 1 | 0 | 1 | 4 | 6 | 12 |
| release-flow/local-checks.ts | 1 | 0 | 0 | 2 | 0 | 3 |
| release-flow/merge.ts | 2 | 0 | 0 | 9 | 0 | 11 |
| release-flow/migrations.ts | 1 | 0 | 0 | 4 | 4 | 9 |
| release-flow/ready.ts | 1 | 0 | 0 | 5 | 1 | 7 |
| release-flow/sync.ts | 0 | 0 | 0 | 15 | 6 | 21 |
| release-flow/temporary.ts | 1 | 0 | 0 | 0 | 1 | 2 |
| release-flow/version.ts | 0 | 0 | 1 | 5 | 2 | 8 |
| screenshots.ts | 0 | 0 | 2 | 8 | 8 | 18 |
| **scripts subtotal** | **20** | **0** | **6** | **99** | **50** | **175** |

### src (paths relative to `src/`; "dir" = eslint or triple-slash directives, listed separately and not counted in the total)

| file | A | B | C (refactor) | C-keep | D | total |
|---|---|---|---|---|---|---|
| App.tsx | 2 | 0 | 23 | 18 | 12 | 55 (+4 dir) |
| benign-errors.ts | 1 | 0 | 0 | 1 | 0 | 2 |
| components/base/ActionMenu.tsx | 0 | 0 | 0 | 2 | 2 | 4 |
| components/base/AlertDialog.tsx | 0 | 0 | 1 | 4 | 4 | 9 |
| components/base/AmountInput.tsx | 0 | 0 | 0 | 1 | 1 | 2 |
| components/base/Button.tsx | 0 | 0 | 1 | 6 | 6 | 13 |
| components/base/Checkbox.tsx | 0 | 0 | 0 | 2 | 2 | 4 |
| components/base/CheckboxBox.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/base/CloseButton.tsx | 0 | 0 | 0 | 2 | 2 | 4 |
| components/base/ColorField.tsx | 0 | 0 | 1 | 1 | 1 | 3 |
| components/base/ComboInput.tsx | 1 | 0 | 1 | 6 | 2 | 10 (+1 dir) |
| components/base/CutText.tsx | 0 | 0 | 1 | 2 | 2 | 5 |
| components/base/DateField.tsx | 0 | 0 | 0 | 3 | 3 | 6 |
| components/base/Dialog.tsx | 3 | 0 | 0 | 11 | 12 | 26 |
| components/base/DropdownLabel.tsx | 0 | 0 | 0 | 3 | 1 | 4 |
| components/base/EmptyState.tsx | 0 | 0 | 0 | 0 | 4 | 4 |
| components/base/ExpandedRow.tsx | 0 | 0 | 0 | 2 | 1 | 3 |
| components/base/FieldFrame.tsx | 0 | 0 | 0 | 5 | 4 | 9 |
| components/base/FormLayout.tsx | 0 | 0 | 0 | 2 | 2 | 4 |
| components/base/IconButton.tsx | 0 | 0 | 0 | 4 | 3 | 7 |
| components/base/IconField.tsx | 1 | 0 | 2 | 7 | 7 | 17 |
| components/base/MenuItem.tsx | 0 | 0 | 0 | 1 | 1 | 2 |
| components/base/MessageBox.tsx | 0 | 0 | 0 | 3 | 2 | 5 |
| components/base/MultiSelect.tsx | 1 | 0 | 1 | 13 | 7 | 22 |
| components/base/OptionContent.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| components/base/ProgressBar.tsx | 0 | 0 | 0 | 2 | 3 | 5 |
| components/base/RefreshPill.tsx | 1 | 0 | 0 | 1 | 0 | 2 |
| components/base/SearchField.tsx | 0 | 0 | 1 | 4 | 3 | 8 |
| components/base/SearchMultiSelect.tsx | 0 | 0 | 0 | 12 | 8 | 20 |
| components/base/SearchSelect.tsx | 0 | 0 | 1 | 9 | 3 | 13 (+1 dir) |
| components/base/Select.tsx | 3 | 0 | 0 | 12 | 3 | 18 |
| components/base/Spinner.tsx | 0 | 0 | 1 | 1 | 1 | 3 |
| components/base/StatusBadge.tsx | 0 | 0 | 0 | 5 | 7 | 12 |
| components/base/Switch.tsx | 1 | 0 | 0 | 2 | 2 | 5 |
| components/base/SyncBadge.tsx | 0 | 0 | 0 | 5 | 5 | 10 |
| components/base/Tabs.tsx | 1 | 0 | 0 | 4 | 4 | 9 |
| components/base/TextButton.tsx | 0 | 0 | 0 | 1 | 0 | 1 |
| components/base/TextInput.tsx | 0 | 0 | 0 | 2 | 0 | 2 |
| components/base/Toast.tsx | 0 | 0 | 1 | 1 | 3 | 5 |
| components/base/ToggleButton.tsx | 0 | 0 | 0 | 1 | 1 | 2 |
| components/base/ToggleGroup.tsx | 2 | 0 | 0 | 3 | 4 | 9 |
| components/base/Tooltip.tsx | 2 | 0 | 0 | 3 | 2 | 7 |
| components/base/TotalCard.tsx | 0 | 0 | 0 | 5 | 10 | 15 |
| components/base/amount.ts | 0 | 0 | 0 | 2 | 0 | 2 |
| components/base/date-mask.ts | 1 | 0 | 0 | 1 | 1 | 3 |
| components/base/escape.ts | 1 | 0 | 0 | 0 | 0 | 1 |
| components/base/expandable-row.ts | 0 | 0 | 1 | 0 | 0 | 1 |
| components/base/field-label.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| components/base/field-styles.ts | 0 | 0 | 1 | 1 | 2 | 4 |
| components/base/search-options.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| components/base/useIsTextCut.ts | 0 | 0 | 0 | 0 | 1 | 1 |
| components/base/useLoadingIndicator.ts | 0 | 0 | 3 | 4 | 0 | 7 |
| components/base/useMask.ts | 2 | 0 | 0 | 2 | 0 | 4 |
| components/data/ApprovalSourceLabel.tsx | 0 | 0 | 1 | 1 | 1 | 3 |
| components/data/BulkUpdateDialog.tsx | 0 | 0 | 0 | 12 | 4 | 16 |
| components/data/ConditionRowEditor.tsx | 0 | 0 | 1 | 9 | 2 | 12 |
| components/data/DataTable.tsx | 1 | 0 | 2 | 39 | 12 | 54 |
| components/data/DataToolbar.tsx | 0 | 0 | 1 | 17 | 8 | 26 |
| components/data/DeleteDialogs.tsx | 0 | 0 | 0 | 6 | 3 | 9 |
| components/data/DetailsPanel.tsx | 0 | 0 | 1 | 27 | 12 | 40 |
| components/data/FeeChooser.tsx | 0 | 0 | 1 | 36 | 9 | 46 |
| components/data/FeesSection.tsx | 0 | 0 | 2 | 9 | 4 | 15 |
| components/data/FilterPanel.tsx | 0 | 0 | 0 | 7 | 3 | 10 |
| components/data/ForSection.tsx | 0 | 0 | 0 | 5 | 2 | 7 |
| components/data/LevelBadge.tsx | 0 | 0 | 0 | 3 | 0 | 3 |
| components/data/LockedFieldsNotice.tsx | 0 | 0 | 0 | 0 | 2 | 2 |
| components/data/Pagination.tsx | 0 | 0 | 1 | 8 | 3 | 12 |
| components/data/ProposalSection.tsx | 0 | 0 | 0 | 11 | 3 | 14 |
| components/data/RecordDialog.tsx | 0 | 0 | 0 | 11 | 3 | 14 |
| components/data/RecordTransactionSection.tsx | 0 | 0 | 0 | 3 | 2 | 5 |
| components/data/ResultCardEditor.tsx | 0 | 0 | 2 | 7 | 2 | 11 |
| components/data/ResyncDialog.tsx | 0 | 0 | 0 | 3 | 1 | 4 |
| components/data/RuleSections.tsx | 0 | 0 | 0 | 4 | 6 | 10 |
| components/data/SelectionBar.tsx | 0 | 0 | 0 | 4 | 2 | 6 |
| components/data/TransactionRecordsSection.tsx | 0 | 0 | 2 | 6 | 20 | 28 |
| components/data/TransactionStatusBadge.tsx | 0 | 0 | 0 | 0 | 4 | 4 |
| components/data/conditions.ts | 0 | 0 | 1 | 5 | 2 | 8 |
| components/data/form.ts | 0 | 0 | 0 | 11 | 5 | 16 |
| components/data/import/ConfirmStep.tsx | 0 | 0 | 0 | 8 | 1 | 9 |
| components/data/import/FileSettings.tsx | 0 | 0 | 0 | 3 | 4 | 7 |
| components/data/import/FilterStep.tsx | 1 | 0 | 0 | 18 | 7 | 26 |
| components/data/import/FormatEditor.tsx | 0 | 0 | 2 | 34 | 8 | 44 (+1 dir) |
| components/data/import/FormatSetupStep.tsx | 1 | 0 | 0 | 15 | 4 | 20 |
| components/data/import/MapStep.tsx | 1 | 0 | 2 | 27 | 6 | 36 |
| components/data/import/PreviewTable.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| components/data/import/ResultPanel.tsx | 0 | 0 | 0 | 2 | 1 | 3 |
| components/data/import/ResultStep.tsx | 0 | 0 | 0 | 17 | 15 | 32 |
| components/data/import/RowCount.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| components/data/import/RunningStep.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| components/data/import/StatementWizard.tsx | 0 | 0 | 8 | 61 | 25 | 94 (+1 dir) |
| components/data/import/StepIndicator.tsx | 0 | 0 | 0 | 3 | 2 | 5 |
| components/data/import/StepPreview.tsx | 0 | 0 | 0 | 4 | 2 | 6 (+1 dir) |
| components/data/import/StepView.tsx | 0 | 0 | 2 | 13 | 3 | 18 |
| components/data/import/StepsStep.tsx | 0 | 0 | 3 | 20 | 9 | 32 |
| components/data/import/UploadStep.tsx | 2 | 0 | 0 | 1 | 4 | 7 |
| components/data/import/formatSteps.ts | 0 | 0 | 1 | 25 | 8 | 34 |
| components/data/import/timeZones.ts | 0 | 0 | 0 | 9 | 0 | 9 |
| components/data/panelLoad.ts | 2 | 0 | 0 | 9 | 1 | 12 (+1 dir) |
| components/data/pinned.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| components/data/selection.ts | 0 | 0 | 0 | 2 | 3 | 5 |
| components/data/table-cells.tsx | 0 | 0 | 0 | 6 | 1 | 7 |
| components/data/table-styles.ts | 0 | 0 | 0 | 6 | 2 | 8 |
| components/data/types.ts | 0 | 0 | 0 | 18 | 3 | 21 |
| components/data/useSave.ts | 0 | 0 | 0 | 7 | 4 | 11 |
| components/reports/AllTimeReturnCard.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/reports/BankCommissionsSpotlightCard.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/reports/CategorySparklineGrid.tsx | 0 | 0 | 0 | 2 | 2 | 4 |
| components/reports/ChartTooltip.tsx | 0 | 0 | 0 | 1 | 3 | 4 |
| components/reports/ColorDot.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/reports/CommissionsSpotlightCard.tsx | 0 | 0 | 1 | 2 | 1 | 4 |
| components/reports/ComparisonBar.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/reports/ComparisonCard.tsx | 0 | 0 | 0 | 4 | 4 | 8 |
| components/reports/CurrencyMixCard.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| components/reports/DividendsSpotlightCard.tsx | 0 | 0 | 0 | 2 | 1 | 3 |
| components/reports/DonutChart.tsx | 0 | 0 | 0 | 6 | 4 | 10 |
| components/reports/HoldingDrilldown.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/reports/KpiStrip.tsx | 0 | 0 | 1 | 8 | 8 | 17 |
| components/reports/PairedBarsChart.tsx | 0 | 0 | 0 | 6 | 1 | 7 |
| components/reports/PassiveIncomeSpotlightCard.tsx | 0 | 0 | 1 | 1 | 1 | 3 |
| components/reports/QuadrantMatrix.tsx | 0 | 0 | 0 | 1 | 1 | 2 |
| components/reports/RankedBarsChart.tsx | 0 | 0 | 0 | 1 | 4 | 5 |
| components/reports/ReportPage.tsx | 0 | 0 | 0 | 4 | 2 | 6 |
| components/reports/ReportPeriodBar.tsx | 0 | 0 | 0 | 0 | 5 | 5 |
| components/reports/ReportSection.tsx | 0 | 0 | 0 | 6 | 6 | 12 |
| components/reports/ReportTable.tsx | 0 | 0 | 0 | 12 | 9 | 21 |
| components/reports/RowDrilldown.tsx | 0 | 0 | 0 | 5 | 13 | 18 |
| components/reports/RunwayBarsChart.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/reports/RunwayScenarioCard.tsx | 0 | 0 | 0 | 0 | 1 | 1 |
| components/reports/ShareShiftChart.tsx | 0 | 0 | 0 | 0 | 2 | 2 |
| components/reports/StackedBarChart.tsx | 0 | 0 | 2 | 1 | 6 | 9 |
| components/reports/SubscriptionsSpotlightCard.tsx | 0 | 0 | 1 | 1 | 1 | 3 |
| components/reports/TopRecordsCard.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| components/reports/WaterfallChart.tsx | 0 | 0 | 1 | 2 | 3 | 6 |
| components/reports/report-csv.ts | 0 | 0 | 0 | 11 | 9 | 20 |
| components/reports/report-shown.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| components/reports/runway.ts | 0 | 0 | 0 | 0 | 2 | 2 |
| components/settings/BackupsPage.tsx | 0 | 0 | 1 | 10 | 7 | 18 |
| components/settings/SettingsDialog.tsx | 0 | 0 | 0 | 5 | 2 | 7 |
| components/settings/SettingsGroup.tsx | 0 | 0 | 0 | 1 | 2 | 3 |
| components/settings/offers.ts | 0 | 0 | 0 | 3 | 1 | 4 |
| csv/encoding.ts | 0 | 0 | 1 | 6 | 3 | 10 |
| csv/filter.ts | 0 | 0 | 0 | 6 | 6 | 12 |
| csv/format.ts | 0 | 0 | 2 | 29 | 9 | 40 |
| csv/header.ts | 0 | 0 | 0 | 2 | 1 | 3 |
| csv/mapping.ts | 0 | 0 | 0 | 15 | 4 | 19 |
| csv/read.ts | 1 | 0 | 0 | 3 | 0 | 4 |
| csv/separator.ts | 0 | 0 | 1 | 3 | 0 | 4 |
| csv/types.ts | 0 | 0 | 0 | 1 | 0 | 1 |
| format/configs.ts | 0 | 0 | 0 | 5 | 5 | 10 |
| format/formatters.ts | 0 | 0 | 1 | 19 | 6 | 26 |
| layout/AppMark.tsx | 0 | 0 | 0 | 1 | 0 | 1 |
| layout/DemoBar.tsx | 1 | 0 | 0 | 4 | 0 | 5 |
| layout/Header.tsx | 1 | 0 | 1 | 11 | 2 | 15 |
| layout/Placeholder.tsx | 0 | 2 | 0 | 0 | 0 | 2 |
| layout/Sidebar.tsx | 0 | 0 | 0 | 3 | 1 | 4 |
| layout/SyncIndicator.tsx | 0 | 0 | 0 | 9 | 3 | 12 |
| layout/WorkingArea.tsx | 0 | 0 | 0 | 3 | 1 | 4 |
| layout/menu.ts | 0 | 0 | 0 | 5 | 4 | 9 |
| layout/sync-state.ts | 0 | 0 | 0 | 2 | 0 | 2 |
| layout/useBackupSettings.ts | 0 | 0 | 0 | 4 | 0 | 4 |
| layout/useSelection.ts | 0 | 0 | 1 | 18 | 3 | 22 |
| layout/years.ts | 0 | 0 | 0 | 6 | 0 | 6 |
| styles/chart-colors.ts | 0 | 0 | 0 | 3 | 28 | 31 |
| styles/chart-palettes.css | 0 | 0 | 0 | 6 | 0 | 6 |
| styles/classes.ts | 0 | 0 | 0 | 3 | 1 | 4 |
| styles/index.css | 1 | 0 | 0 | 10 | 3 | 14 |
| styles/popups.ts | 0 | 0 | 0 | 4 | 0 | 4 |
| styles/theme.ts | 0 | 0 | 0 | 10 | 13 | 23 |
| styles/themes.css | 0 | 0 | 0 | 1 | 16 | 17 |
| styles/useAppearance.ts | 0 | 0 | 0 | 3 | 0 | 3 |
| vite-env.d.ts | 0 | 0 | 0 | 0 | 1 | 1 (+1 dir) |
| **src subtotal** | **35** | **2** | **88** | **1034** | **602** | **1761** (+11 dir) |

### Totals

| area | A | B | C (refactor) | C-keep | D | total |
|---|---|---|---|---|---|---|
| scripts | 20 | 0 | 6 | 99 | 50 | 175 |
| src (UI area) | 35 | 2 | 88 | 1034 | 602 | 1761 (+11 directives) |
| **all** | **55** | **2** | **94** | **1133** | **652** | **1936** |

How to read C-keep: most C-keep comments in src are prop and type docs that give a contract the type cannot hold (what `undefined` or `null` means, when a callback fires, which page uses it). Many could shrink but not go away. The 88 C-refactor items are listed in full below. Some are one comment repeated many times (App.tsx: 12 copies of the same reload comment).

## A items

### scripts

| file:line | quote | quirk | action |
|---|---|---|---|
| generate-rates-seed.ts:36 | "The default pairs are synced from the year of the earliest record" | A stub records source (`earliestDate: () => SEED_START`) makes the app's sync start at the seed start | keep |
| release-flow/check.ts:18 | "It is told by the gate itself, never by the clone" | The Quality gate checkout has one commit. A shallow local clone looks the same, so the gate has to say it is the gate | keep |
| release-flow/check.ts:162 | "The website writes the ends of lines its own way." | GitHub returns the PR body with CRLF | reword: "GitHub returns the PR body with CRLF line ends." |
| release-flow/cli.ts:53 | "GitHub ends an error at the end of its line" | GitHub workflow commands end at a newline, so `%` and `\n` must be escaped as `%25` and `%0A` | reword: "Workflow commands end at a newline: escape % and newlines (%25, %0A) so a long message stays one error." |
| release-flow/context.ts:69 | "A program may end without reading all of its input" | Writing stdin to a child that has exited raises EPIPE, which is ignored; the exit code decides | keep |
| release-flow/dev-database.ts:37 | "The full history: a merge that took the folder of main would hide the commits" | git history simplification hides branch commits after a merge that took main's version of the path | keep |
| release-flow/dev-database.ts:115 | "lsof ... ends with 1 when there are none" | lsof exits 1 when no process has the file open | keep |
| release-flow/drizzle.ts:36 | "drizzle-kit ends with 0 after this error too" | drizzle-kit exits 0 after "Interactive prompts require a TTY" | keep |
| release-flow/git.ts:31 | "In a clone whose history is cut it may be missing, and git then says only that there is none" | merge-base in a shallow clone fails without saying why | keep |
| release-flow/git.ts:60 | "In a clone whose history is cut, \"no\" may mean only that the way between the two is missing." | is-ancestor in a shallow clone can return a false "no" | keep |
| release-flow/git.ts:65 | "Anywhere else it would cut the history of the repository, for all of its worktrees" / "Use it, not `origin/main`, which other worktrees move too" | `fetch --depth=1` makes the shared repo shallow, and `origin/main` is shared across worktrees | keep |
| release-flow/git.ts:185 | "The code is the number of conflicts, 127 at most; above it, git failed." | git merge-file exit-code contract | keep |
| release-flow/git.ts:203 | "1 means conflicts, and only together with a tree." | git merge-tree exit-code contract | keep |
| release-flow/github.ts:71 | "A push to a draft leaves a skipped run on its commit, and a newer run cancels the one before it." | GitHub check-run behaviour | keep |
| release-flow/local-checks.ts:4 (2nd para) | "it rebuilds better-sqlite3 for Electron" | The build rebuilds the native module for Electron's ABI, so it must run after the unit tests (Node ABI) and before e2e | keep |
| release-flow/merge.ts:66 | "right after a push, the pull request may still name the commit before it" | GitHub PR head lags a push, so git ls-remote is asked | keep |
| release-flow/merge.ts:119 | "An answer can be lost on the way" | gh can fail even though the merge happened, so the PR state is checked again | keep |
| release-flow/migrations.ts:93 | "Drizzle runs only a migration later than the last one a database ran." | Drizzle migrator compares `when` timestamps, not names | keep |
| release-flow/ready.ts:55 | "GitHub takes a moment for it, and marked ready before that, the Quality gate would run on the commit before." | PR head lags a push | keep |
| release-flow/temporary.ts:10 | "drizzle-kit compares paths, and the temporary folder of macOS is a link." | macOS `/var` is a symlink to `/private/var`, so the path goes through realpath | keep |

### src

| file:line | quote | quirk | action |
|---|---|---|---|
| App.tsx:176 | "Setting the state then would leave an update that changes nothing in the queue, and React would apply it over the pages kept at the next switch" | A no-op React state update queued while nothing waits would be applied later over the kept pages, so the signal is dropped by a ref check | keep |
| App.tsx:385 | "The elements of the last commit, read once in the render where the page changes" | A ref is read during render on purpose (goes with the `react-hooks/refs` disable at :382) | keep |
| benign-errors.ts:1 | "ResizeObserver could not deliver every resize within one animation frame" | Browser "ResizeObserver loop" error is harmless | keep summary, drop `@param` |
| components/base/ComboInput.tsx:133 | "Picked before the field loses the focus, which would close the list." | mousedown fires before blur, so the pick happens on mousedown with preventDefault | keep |
| components/base/Dialog.tsx:30 | "Radix also renders hidden inputs for a checkbox or a dropdown inside a form" | Radix bubble inputs are `aria-hidden` and must be skipped by the autofocus selector | keep |
| components/base/Dialog.tsx:56 | "The page opens the dialog with its own button, not a Radix trigger, so the frame remembers where to return." | Without a Radix trigger, focus return is done by hand | keep |
| components/base/Dialog.tsx:72 | "without one, Radix focuses X, the first button." | Radix default autofocus | keep |
| components/base/IconField.tsx:83 | "the last groups never reach the top." | Scroll-spy cannot mark the last groups, so a chip click pins the mark | keep |
| components/base/MultiSelect.tsx:126 | "a button cannot hold another one." | HTML: no nested buttons, so the X overlays the trigger | keep |
| components/base/RefreshPill.tsx:15 | "Chrome measures sticky from the padding edge of the scroll container." | Chromium sticky offset quirk | keep |
| components/base/Select.tsx:96 | "No asChild: Radix wraps the label in a fragment, which cannot take the props asChild passes." | Radix Select.Value limitation | keep |
| components/base/Select.tsx:132 | "Not by `data-state`: the tooltip around the option writes its own state there." | Tooltip and Radix item collide on `data-state` | keep |
| components/base/Select.tsx:134 | "A disabled option keeps pointer events, so its hint shows; Radix does not pick it." | Disabled elements get no hover, so pointer events are kept and Radix still blocks selection | keep |
| components/base/Switch.tsx:41 | "so hover still triggers when the switch itself is disabled." | Disabled controls fire no pointer events | keep |
| components/base/Tabs.tsx:69 | "Radix focuses the tab from script on mouse down, which the browser may show with the keyboard focus ring" | Radix and Chromium focus-visible quirk | keep |
| components/base/ToggleGroup.tsx:71 | "on the button itself it would take over its pressed state." | Tooltip trigger overwrites Radix `data-state` | keep |
| components/base/ToggleGroup.tsx:90 | "Radix sends '' when the selected button is clicked again" | Radix single ToggleGroup deselect | keep |
| components/base/Tooltip.tsx:25 | "switching `open` between a value and undefined would make Radix warn." | Controlled vs uncontrolled warning | keep |
| components/base/Tooltip.tsx:32 | "Focus that Tab did not move, such as the focus a closed dialog gives back ... Skip when disabled so ... Select.Item never blocks their own onFocus" | Radix tooltip opens on programmatic focus, and preventDefault would break Select.Item | keep (second sentence in the same style as the first) |
| components/base/date-mask.ts:17 | "`new Date` reads years 0 to 99 as 1900 to 1999" | JS Date legacy | keep |
| components/base/escape.ts:1 | "A dialog sees Esc before the field does, so the field cannot stop it" | Radix Dialog listens for Esc on document (capture) | keep |
| components/base/useMask.ts:13 | "React writes the masked value back, which moves it to the end." | Controlled input caret jump | keep |
| components/base/useMask.ts:27 | "Nothing changes, so there is no render: put the text and the caret back here." | React skips the render when the state is equal, so the DOM is fixed by hand | keep |
| components/data/DataTable.tsx:190 | "The table keeps the values of a row while its data is the same array; new columns ... need their values read again." | TanStack caches row values per data identity, so `columnDefs` is a deliberately unused memo dependency (hence the disable at :192) | keep and move the reason onto the directive line |
| components/data/import/FilterStep.tsx:232 | "a blank one cannot be the value of an option." | Radix Select forbids `''` as an item value, so the index is used | reword: "Radix Select forbids '' as a value, so an option is its index." |
| components/data/import/FormatSetupStep.tsx:181 | "The same file picked again is a change too." | `<input type=file>` fires no change for the same file unless its value is cleared | reword (both copies): "Cleared so that picking the same file again fires change." |
| components/data/import/MapStep.tsx:6 | "a dropdown value cannot be empty" | Same Radix rule as above (also behind `noFormat = '-'` in StatementWizard.tsx:212, which does not say so) | keep; give StatementWizard.tsx:212 the same reason |
| components/data/import/UploadStep.tsx:37 | "Moving onto the icon, a text, or the button inside is still over the area." | dragleave fires when the pointer enters a child | keep |
| components/data/import/UploadStep.tsx:66 | "The same file picked again is a change too." | Copy of FormatSetupStep.tsx:181 | reword as above |
| components/data/panelLoad.ts:53 | "After the effects of this render: a load ended by its cleanup may be followed by the next one, which starts in the same commit" | queueMicrotask waits past the effect cleanup and re-run of one commit | keep |
| components/data/panelLoad.ts:69 | "After the sections started their loads in the effects of this render" | Same microtask ordering trick | keep |
| csv/read.ts:19 | "The mark is not text in any encoding: a Windows one would read it as letters, such as \"п»ї\"" | A UTF-8 BOM decoded as cp1251 or 1252 becomes letters | keep |
| layout/DemoBar.tsx:72 | "which it starts once this has painted: the app does not answer until it ends" | The main process blocks while it generates and waits for this overlay to paint first (electron/main.ts:316) | keep, and name the other side: "(electron/main.ts waits for this paint)" |
| layout/Header.tsx:112 | "by the place of the key, so they work in every keyboard layout." | `event.code` instead of `event.key` | keep |
| styles/index.css:91 | "No font family may be named after a text style below (body, title, ...)." | Tailwind v4 makes a `font-*` utility from every `--font-*` theme key, which would clash with the `@utility font-body` text styles | reword: "Tailwind makes a font-* utility from each --font-* key; a family named like a text style (body, title) would clash with the utilities below." |

## B items

None in scripts. No TODO, FIXME, "for now", "temporary" or "later" as deferred work in any of these files. Every "until", "later" and "not yet" is behaviour, apart from the two below.

| file:line | exact text |
|---|---|
| layout/Placeholder.tsx:2 | `/** Title of the page that is not built yet. */` |
| layout/Placeholder.tsx:6 | `/** Shown instead of a page that is not built yet (user-interface.md 3.1). */` |

These are borderline. The component is the fallback at App.tsx:741 for menu pages with no implementation. Check whether any `PageId` still reaches it. If none does, the component and both comments can go. If some do, those pages are the deferred work.

## Directives

| file:line | directive | reason |
|---|---|---|
| src/App.tsx:259 (enable :272) | `eslint-disable react-hooks/exhaustive-deps` | given: "the functions only set state" |
| src/App.tsx:382 (enable :396) | `eslint-disable react-hooks/refs` | given: "the last commit is read on a page change only" (A item App.tsx:385) |
| src/components/data/DataTable.tsx:192 | `eslint-disable-next-line react-hooks/exhaustive-deps` | not on the line; the comment above it (:190) gives it: `columnDefs` re-reads TanStack values |
| src/components/data/panelLoad.ts:144 | `eslint-disable-next-line react-hooks/exhaustive-deps` | not on the line; :143 gives it: "`load` is new on every render" |
| src/components/data/import/StepPreview.tsx:42 | `eslint-disable-next-line react-hooks/exhaustive-deps` | not on the line; :41 gives it: "`step` is read through `key`" |
| src/components/data/import/FormatEditor.tsx:165 | `eslint-disable-next-line react-hooks/exhaustive-deps` | given: "only the file given when the editor opens" |
| src/components/data/import/StatementWizard.tsx:282 | `eslint-disable-next-line react-hooks/exhaustive-deps` | given: "only the file given when the wizard opens" |
| src/components/base/SearchSelect.tsx:77 | `eslint-disable-next-line react-hooks/exhaustive-deps` | **missing**. It leaves out `optionId`, which is rebuilt every render. Fix: build the id inline (`${listId}-${highlight}`) with deps `[open, highlight, listId]` and drop the directive |
| src/components/base/ComboInput.tsx:64 | `eslint-disable-next-line react-hooks/exhaustive-deps` | **missing**. Same `optionId` cause and fix as SearchSelect |
| src/vite-env.d.ts:1 | `/// <reference types="vite/client" />` | standard Vite; not a suppression |

No ts-expect-error or ts-ignore anywhere in the area. No directives in scripts. For the three "reason on the line above" cases, put the reason after `--` on the directive itself.

## C items by remedy

### Rename
- App.tsx:86 | pages that list the header's year | `yearPages` -> `pagesFollowingYear`, delete comment
- App.tsx:107 | year of the header when the link was clicked | `KeptPage.year` -> `yearAtLink`
- App.tsx:113 | how a kept page is hidden without unmounting | `keptHidden` -> `hiddenButMountedClasses`
- App.tsx:126 | longest time the page left stays | `leavingAtMost` -> `LEAVING_PAGE_MAX_MS`
- App.tsx:166/168 | restored scroll; counter so a kept report is not reused | `reportSession` -> `freshReportGeneration` (key part); `restoredScrollTop` is fine, drop that comment
- App.tsx:172 | pages in sight at last commit | `committed` -> `lastCommit`
- base/ComboInput.tsx:36 | typed since the list opened | `typed` -> `typedSinceOpen`
- base/CutText.tsx:20 | whole text while cut | `whole` -> `fullTextWhileCut`
- base/IconField.tsx:80 | chip marked = group at top of grid | `active` -> `groupAtTop`
- base/IconField.tsx:108 | grid scrolled to chosen icon yet | `placed` -> `scrolledToChosen`
- base/SearchField.tsx:16 | wait for next keystroke | `searchDelay` -> `SEARCH_DEBOUNCE_MS` (and see Extract: shared with FeeChooser)
- base/useLoadingIndicator.ts:4, :6, :24 | defaults 300/400 ms; first 400 ms shown | `defaultShowAfter` -> `DEFAULT_SHOW_AFTER_MS`, `showFor` -> `MIN_VISIBLE_MS`, `held` -> `withinMinVisible`; remove the "300"/"400" numbers from :10 and :14, which duplicate the constants
- base/field-styles.ts:13 | `padding` sets the height | param `padding` -> `heightPadding`, or a `size: 'sm' | 'md'` union
- data/ConditionRowEditor.tsx:19 | operators that take a list | `SEVERAL` -> `LIST_OPERATORS`
- data/conditions.ts:18 | operator a kind starts with | `STARTS_WITH` -> `DEFAULT_OPERATOR_BY_KIND` (the current name reads like the operator "starts with")
- data/DataTable.tsx:59 | at least this many rows high | `minRows` -> `MIN_BODY_ROWS`
- data/DataTable.tsx:100 | something else uses the arrow keys | `keysTaken` -> `arrowKeysTakenElsewhere` (see Extract for the copy in Header)
- data/DataToolbar.tsx:68 | focus goes to toolbar after Clear selection | `focusToolbar` -> `focusToolbarAfterClear`
- data/DetailsPanel.tsx:86 | something that takes Esc is open | `overlaySelector` -> `ESCAPE_OWNER_SELECTOR` (see Extract)
- data/Pagination.tsx:6 | "1-based." | prop `page` -> `pageNumber`
- data/TransactionRecordsSection.tsx:27 | signed amount the record adds | `adds` -> `signedContribution`
- data/import/FormatEditor.tsx:122, StatementWizard.tsx:160, :166, StepView.tsx:74, StepsStep.tsx:28, MapStep.tsx:96 | "Next was clicked ...: the issues show from then on" (6 copies) | `checked` -> `showIssues` (or `issuesShown`); the comments then go
- data/import/MapStep.tsx:82 | prop `rows` is "the header row of the file" | rename to `header` (or say rows if it is the whole table)
- layout/useSelection.ts:130 | page size that lists every currency | `ALL` -> `ALL_ROWS_PAGE_SIZE`
- csv/encoding.ts:22 | sample compared | `sampleSize` -> `ENCODING_SAMPLE_BYTES`; drop "64 KB" from the :66 `@returns`
- csv/separator.ts:8 | rows compared | `rowsCompared` -> `ROWS_COMPARED_AFTER_HEADER`
- scripts/release-flow/version.ts:50 | two regexes: package.json, package-lock.json | split `APP_VERSIONS` into `PACKAGE_JSON_VERSION` and `LOCK_ROOT_VERSION`

### Extract function / shared module
- App.tsx:566, 581, 596, 611, 624, 639, 654, 666, 678, 690, 706, 721 | the same "A write may add or remove the last records of a year, or of a currency with a sync status." 12 times, each before `reloadYears(); reloadCurrencies();` | extract `reloadAfterWrite(selection)` with one comment (12 comments become 1)
- App.tsx:159/161/163 | three states each "forgotten by any other navigation or write" | a navigation reducer, or `clearNavigationContext()` called from `open`, `onWrite` and so on, so the lifetime rule lives in one place
- base/SearchField.tsx debounce + data/FeeChooser.tsx:21/24 `SEARCH_DELAY` + `useDelayedSearch` + DataToolbar.tsx:15 "300 ms" | three copies of one debounce rule | one `useDebouncedSearch` hook and `SEARCH_DEBOUNCE_MS` in base
- base/MultiSelect.tsx:64/80 and SearchMultiSelect.tsx:52/63 | `triggerLabel` and `labelCandidates` copied with the same doc | one shared helper (SearchMultiSelect's doc already says "as of `MultiSelect`")
- data/DataTable.tsx:100, data/DetailsPanel.tsx:86, layout/Header.tsx:189 | three versions of "a dialog, menu, or listbox owns the keys" | `isKeyOwnedElsewhere(event)` in base, used by all three
- data/DataTable.tsx:226, data/DetailsPanel.tsx:113 | "a page kept in memory behind another page" checked as `closest('[inert]')` | `isInKeptPage(element)` next to App's `keptHidden`, which makes the contract explicit
- reports: CommissionsSpotlightCard.tsx:29 `splitShares`, KpiStrip.tsx:121 `pairShares`, PassiveIncomeSpotlightCard.tsx:23 `twoPartShares`, SubscriptionsSpotlightCard.tsx:44 (inline) | four versions of "a part below zero has no share, the other is the whole" | one `twoPartShares()` in a reports helper module; the four comments become one
- reports: StackedBarChart.tsx:319, WaterfallChart.tsx:138 | duplicate `axisTick` | shared `chartAxisTick` constant
- data/table-cells.tsx:70 `CutText`, reports/ReportTable.tsx:336 `CutText`, DonutChart.tsx:161 `LegendName`, RankedBarsChart.tsx:168 `BarItemName`, SearchMultiSelect.tsx:210 `OptionLabel` | five "cut with ... and whole in a tooltip" components | one base `CutLabel` (base/CutText already exists; reuse it)
- data/import/FormatEditor.tsx:288, StatementWizard.tsx:557, StepView.tsx:100 | the same 3-line comment explaining `min-h-[calc(300px-164px)]` | `WIZARD_BODY_MIN_HEIGHT` class constant (or a `<WizardBody>` wrapper) with the comment once
- data/import/FormatEditor.tsx:83 and StatementWizard.tsx:209 | duplicate `fromRows = 'From the rows'` with the same doc | one exported `FROM_ROWS`
- data/import/FormatEditor.tsx:168/171/182/203/206 vs StatementWizard.tsx:310/313/333/506/359 | the same helpers (accountValues, accountText/accountOf, accountInput, needed, openStep/edit) with near-identical docs | extract a `useFileAccount(fields, institution)` hook shared by both
- scripts/screenshots.ts:132 | `shoot(page, file, menu)` with a boolean | `shoot` and `shootWithoutMenu`, or `{ menu: 'shown' | 'hidden' }`

### Named constant
- data/import/ConfirmStep.tsx:25, formatSteps.ts:168 (`previewTitle` "(first 5 rows)"), StepsStep.tsx:350 | "first 5 rows" three times | `PREVIEW_ROW_COUNT = 5`, used in the title text as well
- data/import/StatementWizard.tsx:190 | `minimumRunning = 400` "like every loading indicator" | import `MIN_VISIBLE_MS` from useLoadingIndicator instead of a second 400
- data/import/StepsStep.tsx:265 | literal `'(blank)'` | reuse `blankLabel` from FilterStep.tsx:35 as an exported `BLANK_LABEL`
- base/Toast.tsx:16 | "Defaults to 6000"; `0` keeps it open | `DEFAULT_TOAST_MS`, and `durationMs: number | 'sticky'` instead of the `0` sentinel
- csv/encoding.ts:66 | "at least a tenth of the words" | `CENTRAL_SIGN_SHARE = 0.1`
- data/panelLoad.ts:18 | "300 ms" twice in the doc while `panelWaitMs` exists | refer to `panelWaitMs` (rename `PANEL_WAIT_MS`)
- settings/BackupsPage.tsx:106 | "for one second after the click at least" | refer to `RUN_NOW_MIN_MS` (it exists; the doc repeats it)

### Type / union
- base/ColorField.tsx:9 | "`#rrggbb`, in any case." | `type HexColor = \`#${string}\``
- data/FeeChooser.tsx:45, FeesSection.tsx:9 (and other "`YYYY-MM-DD`." props) | ISO date in a doc | `type IsoDate = string` alias (branded if wanted) in a shared types module
- settings/BackupsPage.tsx:16 | "ISO time of the last backup" | `IsoDateTime` alias
- format/formatters.ts:94/141/172 | "the percentage, 0–100 as the backend returns it" three times; :197 "seconds since the epoch" | `Percent100` and `EpochSeconds` aliases, so the param docs go
- data/FeesSection.tsx:11 | kind is "Commission", "Tax", or "Hidden fee" | `kind: 'Commission' | 'Tax' | 'Hidden fee'`
- data/ResultCardEditor.tsx:26, :28 | `transfer` or `atm`; `lent` or `borrowed` | string unions instead of `string`
- scripts/release-flow/github.ts:9 | "`OPEN`, `MERGED`, or `CLOSED`." | `state: 'OPEN' | 'MERGED' | 'CLOSED'`
- base/MultiSelect.tsx:59 | "For a mode: whether it is on. Without it the row is an action." | `MultiSelectPreset = { kind: 'mode'; checked: boolean } | { kind: 'action' }`
- data/DetailsPanel.tsx:59 | `relations`: `undefined` loading, `null` = nothing can point at it | explicit union `{ state: 'loading' } | { state: 'none' } | RelationLink[]` (the same `undefined`-while-loading convention is in about 10 props: FeesSection.lines, FeeChooser.choices, RecordTransactionSection.transaction, ...; a shared `Loading<T>` type would remove all of those comments)
- reports: CommissionsSpotlightCard.tsx:10, CurrencyMixCard.tsx:9, DividendsSpotlightCard.tsx:11, PassiveIncomeSpotlightCard.tsx:9, QuadrantMatrix.tsx:14, SubscriptionsSpotlightCard.tsx:14 | "`null` when below zero: it has no share" (6 copies) | `type Share = number | null` with the rule stated once
- base/TotalCard.tsx:23, CategorySparklineGrid.tsx:36, KpiStrip.tsx:32, :256, PairedBarsChart.tsx:26, ComparisonCard.tsx:21 | `favorable?: 'up' | 'down'` documented 6+ times, **with different defaults** ('down' in TotalCard/CategorySparklineGrid/KpiTotalCard, 'up' in KpiMetricCard/PairedBarsChart/ComparisonCard) | `type Favorable = 'up' | 'down'`; better, make it required so no default needs a comment
- csv/format.ts:28/30, :117/119, data/import/formatSteps.ts:26/28 | `amount_includes_commission` and `commission_paid_by` documented three times | shared `CommissionFields` type intersected into FormatStep, StepRows and StepSetup
- data/import/MapStep.tsx:60-70 | six `?: true` flags (amount, handOnly, currency, institution, account, commission) | if they are exclusive, `role?: 'amount' | 'currency' | ...`; if not, keep them but the per-flag docs stay
- data/import/FileSettings.tsx:20/22 and FormatSetupStep.tsx:50/52 | same "rows read, header first" and "lead" docs | `type ReadTable = { rows; lead; settings }`
- csv/format.ts:22, :115 | "Header -> field key" | `type HeaderToField = Record<string, string>`
- data/import/timeZones.ts:3 | "the shape of `TimeZoneChoice` of the main process" | import the type from `@ipc/contract` instead of copying it
- data/types.ts:91 | `Selection` "The same as the backend's `TableSelection`" | derive from or map to the contract type, so the mirror is checked
- data/form.ts:70, useSave.ts:18, many `onSave` props | "`null` from `onSave` means saved" | `Promise<{ ok: true } | { ok: false; errors }>` (FormatEditor's onSave already uses that shape)
- scripts/release-flow/changelog.ts:23 | `version: string | null` where null means "the section in progress" | split into `takeSection(version)` and `takeOpenSection()`

### Boolean parameter -> options or union
- base/Button.tsx:32 | `toolbar?: boolean` = 34px high | `height?: 'field' | 'padded'`
- base/expandable-row.ts:3 | `expandableRowClass(open, clickable = true)` | `{ open, clickable }` options object
- data/ApprovalSourceLabel.tsx:22 | `compact` "For a cell of a table." | `variant: 'cell' | 'details'`
- reports/StackedBarChart.tsx:48 | `percentAxis` | `axis: 'amount' | 'percent'`
- data/import/StepsStep.tsx:334 | `zeroEmpty` | keep, or `emptyWhenZero`
- scripts/release-flow/drizzle.ts:14 | `custom = false` "make one with no SQL" | `generateCustomMigration()` as its own function
- scripts/screenshots.ts:96 | `launch(folder, bar)` | `{ demoBar: boolean }`

### Encode rule
- Spinner.tsx:16 | `!className?.includes('size-')` to avoid two size classes | a `size` prop, or tailwind-merge, rather than string sniffing
- App.tsx:532 | "`useSelection` has switched the year to the page's type" | a `dataScope(selection)` helper on Selection that returns the data scope or undefined, so the contract lives in useSelection

### Split module
- reports/report-csv.ts | holds the `ReportColumn` type and `sortReportRows` as well as the CSV export | move `ReportColumn` and the sort into `report-columns.ts`; keep CSV in report-csv.ts

### Move to docs (spec-ref)
About 75 `user-interface.md N.N` references in src (mostly component summaries like "Button of user-interface.md 2" or "Dialog frame of ... 2.3"). Where the summary only says "X of section N", the link is the only content. Keep those as the one-line component doc; they are cheap and useful for navigation. About 30 add nothing beyond the name (for example TextInput.tsx:12, Checkbox.tsx:19, ToggleButton.tsx:13, Button.tsx:38) and could be dropped if the owner wants none. The rest carry real rules (App.tsx:75/100/481, panelLoad.ts:18, useSelection.ts:37/161, years.ts:8, encoding.ts:66, header.ts:9): C-keep spec-ref. scripts have one (screenshots.ts:28 "user-interface.md 3.1").

### Keep (C-keep), summarized
- scripts (99): almost all are "why" lines in the release flow: ordering ("A push starts the gate, so it waits until main has been looked at again", merge.ts:41), safety ("only the commit that was checked is merged"), and git or GitHub semantics that are not quirks. This code is written as small functions with good names; its comments are mostly the reasons. Keep.
- src prop docs (~600): contracts a type cannot hold ("`undefined` while they load", "the caller then closes the dialog", "a click on its checkbox ... does not count"). Many shrink once the Type items above land.
- src layout and CSS-intent comments (~250): "so the table does not move", "the room of the X, kept while it is not shown". These say why a class is there. Keep; they are the main way to read the Tailwind strings.
- src domain rules (~120): csv/encoding.ts heuristics (:25, :46), csv/filter.ts:12 (statements write `-` for empty), csv/format.ts:76/105 (header bracket matching), formatters.ts:71 (999.5 -> 1k rounding), years.ts. Keep.

## D patterns

1. **Prop doc that repeats the name.** "`/** Layout only. */ className`" appears 15+ times (Checkbox:15, EmptyState:11, MessageBox:41, Spinner:4, StatusBadge:24, SyncBadge:23, Tabs:26, ...). Others: `/** The chosen values. */ value` (MultiSelect:26, SearchMultiSelect:30), `/** Accessible name of the tab list. */ label` (Tabs:17), `/** Number of selected records. */ count` (DeleteDialogs:7). That is the largest D group, about 300.
2. **`@param` and `@returns` that repeat name and type.** `@param value - the number.` (formatters.ts:5), `@param id - the page.` (menu.ts:174/186/196), `@param appearance - the appearance.` (theme.ts:147/157/166), `@param tree - the tree.` (git.ts:154). Most JSDoc blocks in formatters.ts, theme.ts, git.ts and formatSteps.ts have a useful summary plus D params. Drop the params and keep the summary.
3. **Component summary that says the component name in words.** `/** Ranked list of largest individual records in the period. */ TopRecordsCard`, `/** 8px dot of a series color. */ ColorDot`, `/** Status badge of a statement transaction ... */ TransactionStatusBadge`. Almost every reports/*Card and *Chart summary is this.
4. **Old English-JSDoc style with "Optional ..." / "e.g."** in reports/ and some data/ files (TransactionRecordsSection.tsx 20 D, RowDrilldown.tsx 13, ReportTable.tsx, ReportPeriodBar.tsx, StackedBarChart.tsx, report-csv.ts, TotalCard.tsx). Examples: "Optional secondary detail line." (TransactionRecordsSection:95), "Optional currency symbol appended to displayed `amount` cells (e.g. `€`)." (ReportTable:33). These restate `?:`. Delete them.
5. **Map-key usage notes** in styles/chart-colors.ts (28 D): "/** Donut \"Other\" slice. */ other", plus a run of trailing `// Blue`, `// Red`, ... after `var(--chart-blue)`. The key and var names already say it.
6. **CSS section and theme descriptions** in themes.css (16 D): "/* Snow: pure white with neutral cool gray text. */" and banner comments. "default light theme" also repeats theme.ts list order, a stale risk.
7. **Field docs that restate a derived value:** TransactionRecordsSection.tsx:43 "`amount - linked`, signed." on a prop `remainder`. Compute it instead of passing it.

## Notes

- **Inconsistent defaults behind a repeated doc:** `favorable` defaults to `'down'` in TotalCard, CategorySparklineGrid and KpiTotalCard but to `'up'` in KpiMetricCard, PairedBarsChart and ComparisonCard. The comments are correct per component, but the split looks easy to get wrong when wiring a new card. Making the prop required would make it visible. Not a bug as far as I can tell.
- **Possibly stale:** App.tsx:481. The `Page` doc says "`key` is the page, so leaving a page unmounts it and every value it holds ... starts from its default on return". Since kept pages and leaving pages (`kept`, `leaving`, keys like `report:<id>-<session>`), leaving a page does not always unmount it. Reword to name the exceptions (relation-link Back, report deep-link Back, the leaving overlap).
- **Misplaced:** App.tsx:426. The JSX comment "A spinner once shown stays its minimum time" sits above the `selection.error ?` branch. It belongs with `const loading = useLoadingIndicator(...)` at :171, and it is D there anyway because useLoadingIndicator documents it.
- **Numbers copied into comments** that also exist in code (no mismatch found, but a stale risk): Button.tsx:18/27 (px widths repeating `min-w-*`), Dialog.tsx:8/24 (512/640px), AlertDialog.tsx:31, useLoadingIndicator.ts:10/14 (300/400), SearchField.tsx:10 and DataToolbar.tsx:15 (300 ms), SyncIndicator.tsx:39 (400 ms), panelLoad.ts:18 (300 ms), BackupsPage.tsx:106 (one second), table-cells.tsx:80 (208/240px), MultiSelect.tsx:92 and Select.tsx:54/87 (240px), Header.tsx:49 (600px = `@min-[37.5rem]`), SyncIndicator.tsx:55 (720px = `@min-[45rem]`). I checked these against the code; all match today.
- **Unstated reason:** StatementWizard.tsx:212 `noFormat = '-'` has the same Radix empty-value cause as MapStep.tsx:6 but does not say so. ResultStep.tsx:47 `(string & {})` is the TS trick that keeps literal autocompletion and is not explained (C-keep, worth half a line).
- **Removing D would leave little public API undocumented.** The base components have good names and typed props. The risky places are the import wizard prop types (MapStep `ValueControl`, StatementWizard `StatementMore`, formatSteps `StepSetup`). There the docs are mostly C-keep contracts (what `undefined` means, who reads what), not D. Do not mass-delete JSDoc in `components/data/import/`.
- **Cross-module contracts held only by comments:** `[inert]` = kept page (App, DataTable, DetailsPanel); `data-row-key` / `data-expanded-key` (ExpandedRow.tsx:4); `escapeClearsAttribute` (escape.ts, Dialog, SearchField); index.html reading `theme` and `*-background` localStorage keys (theme.ts:116); `.dev-data` (dev-database.ts:10 vs electron/main.ts); `Quality gate` job name (github.ts:45 vs ci.yml). Each of the first three is worth a named helper or constant exported from one place.
- **Prose style split:** scripts and newer src use the plain-English house style. reports/ and parts of data/ (TransactionRecordsSection, LinkedItemCard, TotalCard, StatusBadge variants, StackedBarChart) still use copied "Optional ..., e.g." JSDoc. Nearly all of the latter is D.
