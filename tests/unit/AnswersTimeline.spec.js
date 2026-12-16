import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AnswersTimeline from '@/ux/UserTest/components/answers/AnswersTimeline.vue'
import { formatDateTime } from '@/shared/utils/dateUtils'

jest.mock('chartjs-adapter-date-fns', () => ({}))
jest.mock('vue-chartjs', () => ({
  Line: { name: 'Line', props: ['data'], template: '<div />' },
}))

const slot = { template: '<div><slot /></div>' }
const mountTimeline = (taskAnswers, showExport = true) =>
  mount(AnswersTimeline, {
    props: { taskAnswers, showExport },
    global: {
      plugins: [
        createI18n({
          legacy: false,
          locale: 'en',
          messages: { en: {} },
          missingWarn: false,
          fallbackWarn: false,
        }),
      ],
      stubs: {
        'v-card': slot,
        'v-menu': slot,
        'v-list': slot,
        'v-list-item': {
          template: '<button class="export"><slot /></button>',
        },
        'v-list-item-title': slot,
        'v-icon': true,
        'v-btn': true,
      },
    },
  })

const OriginalURL = global.URL
const createObjectURL = jest.fn()
const revokeObjectURL = jest.fn()

beforeEach(() => {
  createObjectURL.mockReturnValue('blob:timeline')
  global.URL = class extends OriginalURL {
    static createObjectURL = createObjectURL
    static revokeObjectURL = revokeObjectURL
  }
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  global.URL = OriginalURL
  jest.restoreAllMocks()
})

function readBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsText(blob)
  })
}

describe('AnswersTimeline', () => {
  it('downloads the same local dates and counts as the chart, including older results', async () => {
    // Local wall-clock times, so the expectations hold in any timezone.
    const feb1 = new Date(2026, 1, 1, 9, 0)
    const jun17Late = new Date(2026, 5, 17, 23, 59)
    const jun18Early = new Date(2026, 5, 18, 0, 10)

    const wrapper = mountTimeline([
      { lastUpdate: jun18Early.getTime() },
      { lastUpdate: feb1.getTime() },
      { lastUpdate: jun17Late.toISOString() },
      { lastUpdate: new Date(2026, 5, 17, 12, 0) },
      // Firestore timestamps reach the chart from exported study documents.
      { lastUpdate: { seconds: Math.floor(jun17Late.getTime() / 1000) } },
      { lastUpdate: 'invalid' },
      {},
    ])
    const line = wrapper.findComponent({ name: 'Line' })
    expect(line.props('data').labels).toEqual([
      '02/01/2026',
      '06/17/2026',
      '06/18/2026',
    ])
    expect(line.props('data').datasets[0].data).toEqual([1, 3, 1])

    await wrapper.get('button.export').trigger('click')
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const [blob] = createObjectURL.mock.calls[0]
    await expect(readBlob(blob)).resolves.toBe(
      'Date,Number of Answers\n2026-02-01,1\n2026-06-17,3\n2026-06-18,1',
    )
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:timeline')
    wrapper.unmount()
  })

  // Regression for #2861: the chart disagreed with the "Last Update" column on
  // the progress table, which formats the same timestamp in local time.
  it('plots an answer on the day the progress table shows for it', () => {
    // Grouping by the UTC day moved the first of these to the previous day
    // east of Greenwich and the second to the next day west of it, so one of
    // the two is misplaced in every timezone but UTC itself.
    const justAfterMidnight = new Date(2026, 11, 3, 0, 10)
    const justBeforeMidnight = new Date(2026, 11, 8, 23, 50)
    const asChartLabel = (date) =>
      date.toLocaleDateString('en', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })

    const wrapper = mountTimeline([
      { lastUpdate: justAfterMidnight.getTime() },
      { lastUpdate: justBeforeMidnight.getTime() },
    ])

    expect(
      wrapper.findComponent({ name: 'Line' }).props('data').labels,
    ).toEqual([
      asChartLabel(justAfterMidnight),
      asChartLabel(justBeforeMidnight),
    ])
    // The same two timestamps as the progress table renders them.
    expect(formatDateTime(justAfterMidnight.getTime(), 'en')).toContain(
      'December 3, 2026',
    )
    expect(formatDateTime(justBeforeMidnight.getTime(), 'en')).toContain(
      'December 8, 2026',
    )
    wrapper.unmount()
  })

  it('does not offer a download when there are no plottable dates', async () => {
    const wrapper = mountTimeline([{ lastUpdate: 'invalid' }, {}])
    expect(wrapper.find('button.export').exists()).toBe(false)
    await wrapper.setProps({
      taskAnswers: [{ lastUpdate: '2026-06-17T12:00:00Z' }],
    })
    await flushPromises()
    expect(wrapper.find('button.export').exists()).toBe(true)
    wrapper.unmount()
  })

  it('keeps the Card Sorting opt-out', () => {
    const wrapper = mountTimeline(
      [{ lastUpdate: '2026-06-17T12:00:00Z' }],
      false,
    )
    expect(wrapper.find('button.export').exists()).toBe(false)
    wrapper.unmount()
  })
})
