import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { LegacyActivityDetails as LegacyActivityDetailsData } from '@/api/legacyActivitiesApi';

import { LegacyActivityDetails } from './LegacyActivityDetails';

const activity: LegacyActivityDetailsData = {
  id: 1,
  displayId: 'LEG-1001',
  title: 'Historical activity',
  summary: null,
  startDate: null,
  endDate: null,
  activityStatusId: 8,
  activityStatus: 'Archived',
  lookAheadStatus: null,
  leadOrgName: null,
  ministryName: null,
  locationName: null,
  commsMaterials: [],
  translations: [],
  commsContactName: null,
  categories: [],
  tags: [],
  createdDateTime: '2025-01-15T20:00:00.000Z',
  importedAt: '2026-03-20T20:00:00.000Z',
  overview: {
    category: [],
    confidential: null,
    issue: null,
    tags: [],
    significance: null,
  },
  schedule: { schedulingNotes: null, startTime: null, endTime: null },
  comms: {
    materials: [],
    newsReleaseDateTime: null,
    newsReleaseOrigin: null,
    newsReleaseDistribution: null,
    translations: [],
  },
  event: {
    premierStatus: null,
    governmentRepresentatives: [],
    eventPlanners: [],
    venueCity: null,
  },
  sharing: { leadTeam: null, sharedWith: [] },
};

describe('LegacyActivityDetails', () => {
  it('shows Lead Team, Comms Contact, and Shared With as read-only text', () => {
    render(
      <LegacyActivityDetails
        activity={{
          ...activity,
          commsContactName: 'Jordan Lee',
          sharing: {
            leadTeam: 'Regional Operations',
            sharedWith: ['Team One', 'Team Two'],
          },
        }}
      />
    );

    const section = screen.getByRole('heading', {
      name: 'Sharing',
    }).parentElement;
    expect(section).not.toBeNull();
    expect(
      Array.from(section!.querySelectorAll('dt'), (label) => label.textContent)
    ).toEqual(['Lead Team', 'Comms Contact', 'Shared With']);
    expect(
      within(section!).getByText('Lead Team').nextElementSibling
    ).toHaveTextContent('Regional Operations');
    expect(
      within(section!).getByText('Comms Contact').nextElementSibling
    ).toHaveTextContent('Jordan Lee');
    expect(
      within(section!).getByText('Shared With').nextElementSibling
    ).toHaveTextContent('Team One, Team Two');
    expect(within(section!).queryAllByRole('textbox')).toHaveLength(0);
  });

  it('shows placeholders for missing sharing information', () => {
    render(<LegacyActivityDetails activity={activity} />);

    expect(screen.getByText('Lead Team').nextElementSibling).toHaveTextContent(
      '-'
    );
    expect(
      screen.getByText('Comms Contact').nextElementSibling
    ).toHaveTextContent('-');
    expect(
      screen.getByText('Shared With').nextElementSibling
    ).toHaveTextContent('-');
  });

  it('groups schedule dates and times before the notes as read-only text', () => {
    render(
      <LegacyActivityDetails
        activity={{
          ...activity,
          startDate: '2025-01-14',
          endDate: '2025-01-15',
          lastUpdatedDateTime: '2024-01-02T17:00:00.000Z',
          schedule: {
            schedulingNotes: 'Scheduling is subject to approval.',
            startTime: '15:50',
            endTime: '17:30',
            dateStatus: 'Confirmed',
          },
        }}
      />
    );

    const section = screen.getByRole('heading', {
      name: 'Schedule',
    }).parentElement;
    expect(section).not.toBeNull();
    expect(
      Array.from(section!.querySelectorAll('dt'), (label) => label.textContent)
    ).toEqual([
      'Start Date',
      'End Date',
      'Date Status',
      'Start Time',
      'End Time',
      'Scheduling and approval notes',
    ]);
    expect(
      within(section!).getByText('Date Status').nextElementSibling
    ).toHaveTextContent('Confirmed');
    expect(
      screen.getByText('Last Updated').nextElementSibling
    ).toHaveTextContent('Jan 2, 2024 at 10:00 am PCT');
    expect(
      within(section!).getByText('Start Time').nextElementSibling
    ).toHaveTextContent('3:50 pm');
    expect(
      within(section!).getByText('End Time').nextElementSibling
    ).toHaveTextContent('5:30 pm');
    expect(
      within(section!).getByText('Scheduling and approval notes')
        .nextElementSibling
    ).toHaveTextContent('Scheduling is subject to approval.');
    expect(within(section!).queryAllByRole('textbox')).toHaveLength(0);
  });

  it('shows a placeholder for missing scheduling and approval notes', () => {
    render(<LegacyActivityDetails activity={activity} />);

    expect(screen.getByText('Start Time').nextElementSibling).toHaveTextContent(
      '-'
    );
    expect(screen.getByText('End Time').nextElementSibling).toHaveTextContent(
      '-'
    );
    expect(
      screen.getByText('Scheduling and approval notes').nextElementSibling
    ).toHaveTextContent('-');
  });

  it('shows Comms information as read-only text without organization fields', () => {
    render(
      <LegacyActivityDetails
        activity={{
          ...activity,
          leadOrgName: 'Lead organization',
          ministryName: 'Ministry name',
          comms: {
            materials: ['News release', 'Social media'],
            newsReleaseDateTime: { date: '2022-01-03', time: '15:50' },
            newsReleaseOrigin: 'Ministry',
            newsReleaseDistribution: 'Province-wide',
            translations: ['French', 'Punjabi'],
          },
        }}
      />
    );

    const comms = screen.getByRole('heading', { name: 'Comms' }).parentElement;
    expect(comms).not.toBeNull();
    const section = within(comms!);
    for (const [label, value] of [
      ['Comms Materials', 'News release, Social media'],
      ['News Release Date and Time', 'Jan 3, 2022 at 3:50 pm'],
      ['News Release Origin', 'Ministry'],
      ['Distribution', 'Province-wide'],
      ['Translations', 'French, Punjabi'],
    ]) {
      expect(section.getByText(label).nextElementSibling).toHaveTextContent(
        value
      );
    }
    expect(
      Array.from(comms!.querySelectorAll('dt'), (label) => label.textContent)
    ).toEqual([
      'Comms Materials',
      'News Release Date and Time',
      'News Release Origin',
      'News Release Distribution',
      'Translations',
    ]);
    expect(section.queryByText('Lead Organization')).not.toBeInTheDocument();
    expect(section.queryByText('Ministry name')).not.toBeInTheDocument();
    expect(section.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('shows placeholders for missing Comms information', () => {
    render(<LegacyActivityDetails activity={activity} />);

    const comms = screen.getByRole('heading', { name: 'Comms' }).parentElement;
    expect(comms).not.toBeNull();
    const section = within(comms!);
    for (const label of [
      'Comms Materials',
      'News Release Date and Time',
      'News Release Origin',
      'Distribution',
      'Translations',
    ]) {
      expect(section.getByText(label).nextElementSibling).toHaveTextContent(
        '-'
      );
    }
  });

  it('shows the executive summary and status in the Look Ahead section', () => {
    render(
      <LegacyActivityDetails
        activity={{
          ...activity,
          lookAheadStatus: 'changed',
          lookAhead: {
            executiveSummary: 'Historical executive summary',
            section: 'Events',
          },
        }}
      />
    );

    const section = screen.getByRole('heading', {
      name: 'Look Ahead',
    }).parentElement;
    expect(section).not.toBeNull();
    expect(
      within(section!).getByText('Executive Summary').nextElementSibling
    ).toHaveTextContent('Historical executive summary');
    expect(
      within(section!).getByText('Look Ahead Status').nextElementSibling
    ).toHaveTextContent('changed');
    expect(
      within(section!).getByText('Look Ahead Section').nextElementSibling
    ).toHaveTextContent('Events');
    expect(
      Array.from(section!.querySelectorAll('dt'), (label) => label.textContent)
    ).toEqual(['Executive Summary', 'Look Ahead Status', 'Look Ahead Section']);
    expect(within(section!).queryAllByRole('textbox')).toHaveLength(0);
  });

  it('shows a placeholder for a missing executive summary when Look Ahead is visible', () => {
    render(
      <LegacyActivityDetails
        activity={{
          ...activity,
          lookAhead: { executiveSummary: null, section: null },
        }}
      />
    );

    expect(
      screen.getByText('Executive Summary').nextElementSibling
    ).toHaveTextContent('-');
    expect(
      screen.getByText('Look Ahead Section').nextElementSibling
    ).toHaveTextContent('-');
  });

  it('hides Look Ahead when the detail response does not grant access', () => {
    render(<LegacyActivityDetails activity={activity} />);

    expect(
      screen.queryByRole('heading', { name: 'Look Ahead' })
    ).not.toBeInTheDocument();
  });

  it('shows the requested Overview fields as read-only text', () => {
    render(
      <LegacyActivityDetails
        activity={{
          ...activity,
          summary: 'A historical summary',
          leadOrgName: 'Lead organization',
          ministryName: 'Ministry name',
          overview: {
            category: ['Announcement', 'Community'],
            confidential: true,
            issue: false,
            tags: ['North Coast', 'Investment'],
            significance: 'Regional significance',
            notes: 'Historical notes',
          },
        }}
      />
    );

    const overview = screen.getByRole('heading', {
      name: 'Overview',
    }).parentElement;
    expect(overview).not.toBeNull();
    const section = within(overview!);
    for (const [label, value] of [
      ['Category', 'Announcement, Community'],
      ['Title', 'Historical activity'],
      ['Confidential', 'Yes'],
      ['Issue', 'No'],
      ['Summary', 'A historical summary'],
      ['Lead Organization', 'Lead organization'],
      ['Ministry', 'Ministry name'],
      ['Tags', 'North Coast, Investment'],
      ['Significance', 'Regional significance'],
      ['Notes', 'Historical notes'],
    ]) {
      expect(section.getByText(label).nextElementSibling).toHaveTextContent(
        value
      );
    }
    expect(
      Array.from(overview!.querySelectorAll('dt'), (label) =>
        label.textContent?.trim()
      )
    ).toEqual([
      'Category',
      'Title',
      'Last Updated',
      'Confidential',
      'Issue',
      'Summary',
      'Significance',
      'Lead Organization',
      'Ministry',
      'Tags',
      'Notes',
    ]);
    expect(section.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('shows placeholders for missing values and hides Notes without permission', () => {
    render(<LegacyActivityDetails activity={activity} />);

    const overview = screen.getByRole('heading', {
      name: 'Overview',
    }).parentElement;
    expect(overview).not.toBeNull();
    const section = within(overview!);
    for (const label of [
      'Category',
      'Confidential',
      'Issue',
      'Tags',
      'Significance',
    ]) {
      expect(section.getByText(label).nextElementSibling).toHaveTextContent(
        '-'
      );
    }
    expect(section.queryByText('Notes')).not.toBeInTheDocument();
  });

  it('shows Location inside the Event section', () => {
    render(
      <LegacyActivityDetails
        activity={{
          ...activity,
          event: {
            premierStatus: 'Requested',
            governmentRepresentatives: ['Minister One', 'Minister Two'],
            eventPlanners: ['Planner One'],
            venueCity: 'Community Hall, Prince Rupert',
          },
        }}
      />
    );

    const eventSection = screen.getByRole('heading', {
      name: 'Event',
    }).parentElement;
    expect(eventSection).not.toBeNull();
    expect(
      within(eventSection!).getByRole('heading', { name: 'Location' })
    ).toBeVisible();
    const event = within(eventSection!);
    expect(
      event.getByText('Premier Status').nextElementSibling
    ).toHaveTextContent('Requested');
    expect(
      event.getByText('Government Representatives').nextElementSibling
    ).toHaveTextContent('Minister One, Minister Two');
    expect(
      event.getByText('Event Planners').nextElementSibling
    ).toHaveTextContent('Planner One');
    expect(event.queryByText('Created At')).not.toBeInTheDocument();
    expect(event.queryByText('Imported At')).not.toBeInTheDocument();
    expect(
      event.getByText('Venue and City').nextElementSibling
    ).toHaveTextContent('Community Hall, Prince Rupert');
    expect(event.queryByText('Activity ID')).not.toBeInTheDocument();
    expect(event.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('shows placeholders for missing Event information', () => {
    render(<LegacyActivityDetails activity={activity} />);

    for (const label of [
      'Premier Status',
      'Government Representatives',
      'Event Planners',
      'Venue and City',
    ]) {
      expect(screen.getByText(label).nextElementSibling).toHaveTextContent('-');
    }
  });
});
