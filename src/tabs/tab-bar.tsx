/**
 * External dependencies
 */
import {
	useEffect,
	useRef,
	useState,
	type KeyboardEvent,
	type PointerEvent,
} from 'react';
import clsx from 'clsx';

/**
 * WordPress dependencies
 */
import { closeSmall, plus } from '@wordpress/icons';
import { Button, IconButton, Tooltip } from '@wordpress/ui';

/**
 * Internal dependencies
 */
import { showTabContextMenu } from '../menu/app-menu';
import { tabsStore, tabTitle, useTabs, type Tab } from './store';

type Props = {
	onNewTab: () => void;
	onFocusEditor: () => void;
	onCloseTab: ( id: number ) => void;
	onCloseOtherTabs: ( id: number ) => void;
	onSave: () => void;
	onSaveAs: () => void;
};

/** How far, in pixels, the pointer moves before a tab starts dragging. */
const DRAG_THRESHOLD = 4;

export function TabBar( {
	onNewTab,
	onCloseTab,
	onCloseOtherTabs,
	onSave,
	onSaveAs,
	onFocusEditor,
}: Props ) {
	const { tabs, activeId } = useTabs();
	const [ dropIndex, setDropIndex ] = useState< number | null >( null );
	const listRef = useRef< HTMLDivElement >( null );

	/**
	 * The index that a tab dropped at a horizontal position moves to.
	 *
	 * @param clientX The pointer's position.
	 */
	const dropIndexAt = ( clientX: number ) => {
		const items = Array.from( listRef.current?.children ?? [] );
		const index = items.findIndex( ( item ) => {
			const { left, width } = item.getBoundingClientRect();
			return clientX < left + width / 2;
		} );
		return index === -1 ? items.length : index;
	};

	// Uses pointer events instead of HTML drag and drop, which does not
	// work in the window on Windows while dropping files onto it is
	// enabled.
	const startDrag = ( event: PointerEvent, id: number ) => {
		if ( event.button !== 0 ) {
			return;
		}
		const { ownerDocument } = event.currentTarget;
		const startX = event.clientX;
		let dragging = false;

		const onMove = ( moveEvent: globalThis.PointerEvent ) => {
			if (
				! dragging &&
				Math.abs( moveEvent.clientX - startX ) < DRAG_THRESHOLD
			) {
				return;
			}
			dragging = true;
			setDropIndex( dropIndexAt( moveEvent.clientX ) );
		};
		const onEnd = ( endEvent: globalThis.PointerEvent ) => {
			ownerDocument.removeEventListener( 'pointermove', onMove );
			ownerDocument.removeEventListener( 'pointerup', onEnd );
			ownerDocument.removeEventListener( 'pointercancel', onEnd );
			setDropIndex( null );
			if ( ! dragging || endEvent.type === 'pointercancel' ) {
				return;
			}
			const index = dropIndexAt( endEvent.clientX );
			const from = tabsStore
				.getSnapshot()
				.tabs.findIndex( ( tab ) => tab.id === id );
			if ( from !== -1 ) {
				tabsStore.move( id, index > from ? index - 1 : index );
			}
		};
		ownerDocument.addEventListener( 'pointermove', onMove );
		ownerDocument.addEventListener( 'pointerup', onEnd );
		ownerDocument.addEventListener( 'pointercancel', onEnd );
	};

	// Activates the tab first, so that Save and Save As act on it.
	const openContextMenu = ( id: number ) => {
		tabsStore.activate( id );
		showTabContextMenu( {
			close: () => onCloseTab( id ),
			closeOthers: () => onCloseOtherTabs( id ),
			save: onSave,
			saveAs: onSaveAs,
			hasOtherTabs: tabs.length > 1,
		} ).catch( () => {} );
	};

	// Follows the WAI-ARIA tabs pattern: the arrow keys, Home and End move
	// focus between the tabs and activate the focused one.
	const onTabKeyDown = ( event: KeyboardEvent ) => {
		const index = tabs.findIndex( ( tab ) => tab.id === activeId );
		let next: number;
		switch ( event.key ) {
			case 'ArrowLeft':
				next = ( index - 1 + tabs.length ) % tabs.length;
				break;
			case 'ArrowRight':
				next = ( index + 1 ) % tabs.length;
				break;
			case 'Home':
				next = 0;
				break;
			case 'End':
				next = tabs.length - 1;
				break;
			default:
				return;
		}
		event.preventDefault();
		tabsStore.activate( tabs[ next ].id );
	};

	// While a tab has focus, move it to the newly active tab, whether the
	// arrow keys or a shortcut such as Ctrl+Tab switched tabs.
	useEffect( () => {
		const list = listRef.current;
		if ( ! list?.contains( list.ownerDocument.activeElement ) ) {
			return;
		}
		list.querySelector< HTMLElement >(
			'[role="tab"][aria-selected="true"]'
		)?.focus();
	}, [ activeId ] );

	return (
		<div className="minidit-tab-bar">
			<div className="minidit-tab-bar__tabs">
				<div
					ref={ listRef }
					className="minidit-tab-bar__list"
					role="tablist"
					aria-label="Open files"
				>
					{ tabs.map( ( tab, index ) => (
						<TabItem
							key={ tab.id }
							tab={ tab }
							onFocusEditor={ onFocusEditor }
							isActive={ tab.id === activeId }
							dropSide={
								// eslint-disable-next-line no-nested-ternary
								dropIndex === index
									? 'before'
									: dropIndex === index + 1 &&
										  index === tabs.length - 1
										? 'after'
										: undefined
							}
							onClose={ () => onCloseTab( tab.id ) }
							onContextMenu={ () => openContextMenu( tab.id ) }
							onKeyDown={ onTabKeyDown }
							onPointerDown={ ( event ) =>
								startDrag( event, tab.id )
							}
						/>
					) ) }
				</div>
			</div>
			<IconButton
				className="minidit-tab-bar__new"
				label="New Tab"
				icon={ plus }
				variant="minimal"
				tone="neutral"
				size="small"
				onClick={ onNewTab }
			/>
		</div>
	);
}

type TabItemProps = {
	tab: Tab;
	onFocusEditor: () => void;
	isActive: boolean;
	dropSide?: 'before' | 'after';
	onClose: () => void;
	onContextMenu: () => void;
	onKeyDown: ( event: KeyboardEvent ) => void;
	onPointerDown: ( event: PointerEvent ) => void;
};

function TabItem( {
	tab,
	onFocusEditor,
	isActive,
	dropSide,
	onClose,
	onContextMenu,
	onKeyDown,
	onPointerDown,
}: TabItemProps ) {
	const title = tabTitle( tab );
	return (
		// The close button sits on top of the tab button instead of inside it,
		// so that the two buttons are not nested. Mouse handling here covers
		// the whole tab.
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className={ clsx( 'minidit-tab', {
				'is-active': isActive,
				'is-drop-before': dropSide === 'before',
				'is-drop-after': dropSide === 'after',
			} ) }
			onPointerDown={ onPointerDown }
			onMouseDown={ ( event ) => {
				if ( event.button === 0 ) {
					tabsStore.activate( tab.id );
				}
			} }
			onContextMenu={ ( event ) => {
				event.preventDefault();
				onContextMenu();
			} }
			onAuxClick={ ( event ) => {
				if ( event.button === 1 ) {
					onClose();
				}
			} }
		>
			<Tooltip.Root disabled={ ! tab.path }>
				<Tooltip.Trigger
					render={
						<Button
							className="minidit-tab__button"
							variant="minimal"
							tone="neutral"
							size="compact"
							role="tab"
							aria-selected={ isActive }
							tabIndex={ isActive ? 0 : -1 }
							onKeyDown={ onKeyDown }
							onClick={ ( event ) => {
								tabsStore.activate( tab.id );
								// Return focus to the editor after a mouse click,
								// but keep it on the tab for the keyboard.
								if ( event.detail > 0 ) {
									onFocusEditor();
								}
							} }
						/>
					}
				>
					<span className="minidit-tab__title">{ title }</span>
					{ tab.isDirty && (
						<span
							className="minidit-tab__dirty"
							aria-label="Unsaved changes"
						>
							•
						</span>
					) }
				</Tooltip.Trigger>
				<Tooltip.Popup>{ tab.path }</Tooltip.Popup>
			</Tooltip.Root>
			<IconButton
				className="minidit-tab__close"
				label={ `Close ${ title }` }
				icon={ closeSmall }
				variant="minimal"
				tone="neutral"
				size="small"
				// Only the active tab's close button is in the tab order, like
				// the tabs themselves.
				tabIndex={ isActive ? undefined : -1 }
				onMouseDown={ ( event ) => event.stopPropagation() }
				onPointerDown={ ( event ) => event.stopPropagation() }
				onClick={ onClose }
			/>
		</div>
	);
}
