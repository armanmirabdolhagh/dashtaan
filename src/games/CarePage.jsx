// Care (2026-10-12, from the maintainers' "Pet Care" mockup; children, nature and women added 2026-10-13):
// organisations she can follow or donate to — animals, women, nature and children, in that order. Persian
// lists Iranian organisations, every other locale an international set — the data, and the source
// behind every link, are in gamesContent.jsx.
//
// Every link is a plain outbound link she taps; the app fetches nothing, and any payment happens
// on the organisation's own site, which Dashtan never sees. The mockup's per-card counts are not
// shown: there is no source that stays true. The avatar is the group's icon rather than the
// organisation's logo, which the app has no right to ship.
import { careOrgs } from './gamesContent.jsx';
import { t } from '../i18n.js';
import { IcoPaw, IcoTree, IcoKid, IcoWoman, IcoArrowOut } from '../icons.jsx';

const AVATAR_SIZE = 24;
const LINK_ICON_SIZE = 14;

// The group only picks the card's icon; there are no group headings.
const GROUP_ICONS = { animals: IcoPaw, women: IcoWoman, nature: IcoTree, children: IcoKid };

const outbound = { target: '_blank', rel: 'noopener noreferrer' };

function OrgCard({ org, Icon }) {
  return (
    <li className="care-card">
      <span className="care-avatar" aria-hidden="true"><Icon size={AVATAR_SIZE} /></span>
      <span className="care-text">
        <span className="care-name">{org.name}</span>
        <span className="care-about">{org.about}</span>
      </span>
      <span className="care-links">
        <a className="care-donate" href={org.donate} {...outbound}>{t('careOrgs.actions.donate')}</a>
        {org.instagram && (
          <a className="care-handle" href={org.instagram} dir="ltr" {...outbound}>
            <IcoArrowOut size={LINK_ICON_SIZE} aria-hidden="true" />@{org.handle}
          </a>
        )}
      </span>
    </li>
  );
}

function CarePage() {
  return (
    <div className="care-wrap">
      <p className="care-intro">{t('careOrgs.intro.text')}</p>
      <ul className="care-list">
        {careOrgs().map(org => <OrgCard key={org.id} org={org} Icon={GROUP_ICONS[org.group]} />)}
      </ul>
    </div>
  );
}

export { CarePage };
