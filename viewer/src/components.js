// The switch that shows and hides a component, `group`. A component inside
// another (`holder`, its switch) is drawn beside it and not in it, so that
// joints can move them apart. So hiding one hides those inside it here, and
// their own switches stay as they were for when it is shown again.
export function componentSwitch(group, holder = null) {
    let on = true;
    const inside = [];
    const own = {
        shown: true,
        get visible() { return on; },
        set visible(wanted) { on = wanted; own.spread(); },
        spread() {
            own.shown = on && (!holder || holder.shown);
            group.visible = own.shown;
            for (const one of inside) one.spread();
        },
        hold(one) { inside.push(one); },
    };
    holder?.hold(own);
    own.spread();
    return own;
}
