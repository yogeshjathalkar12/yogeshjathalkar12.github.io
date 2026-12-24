import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications, type AppNotification } from '../hooks/NotificationsContext';
import useCloseOutside from '../hooks/useCloseOutside';
import Icon from './crm/Icon';

function relativeTime(dateString: string) {
  const hours = Math.abs(Date.now() - new Date(dateString).getTime()) / 36e5;
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function NotificationBell() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const box = useCloseOutside(open, setOpen);
  const navigate = useNavigate();

  const handleClick = (n: AppNotification) => {
    if (!n.is_read) markAsRead(n.id);
    if (n.action_url) {
      setOpen(false);
      navigate(n.action_url);
    }
  };

  return (
    <div className="dash-icon" ref={box}>
      <button type="button" className="cx-btn plain icon" title="Notifications" aria-label="Notifications" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Icon name="bell" /></button>
      {unreadCount > 0 && <span className="count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      {open && (
        <div className="dash-drop wide">
          <div className="head">
            <span>Notifications</span>
            {unreadCount > 0 && <button type="button" className="cx-link" onClick={markAllAsRead}>Mark all read</button>}
          </div>
          {notifications.length === 0 && <div className="none">No notifications yet.</div>}
          {notifications.map((n) => (
            <button key={n.id} type="button" className={`item${n.is_read ? '' : ' unread'}`} onClick={() => handleClick(n)}>
              <i className={`mark ${n.is_read ? '' : n.type}`} />
              <span className="main">
                <span className="t">{n.title}</span>
                {n.body && <><br /><span className="d">{n.body}</span></>}
                <br /><span className="d">{relativeTime(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
