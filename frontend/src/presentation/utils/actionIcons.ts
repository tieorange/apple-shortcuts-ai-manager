import type { LucideIcon } from "lucide-react";
import {
    Type,
    Hash,
    Globe,
    Bell,
    File,
    Calendar,
    Code2,
    AlignLeft,
    Cpu,
    Share2,
    Play,
    Copy,
    MessageSquare,
    Clock,
    Square,
    Menu,
    SunMedium,
    Volume2,
    Battery,
    Calculator,
    Shuffle,
    Tag,
    Variable,
    RefreshCw,
    List,
    Link,
    LayoutList,
} from "lucide-react";

// Maps Apple Shortcuts action identifiers → Lucide icon component
export const ACTION_ICONS: Record<string, LucideIcon> = {
    "is.workflow.actions.gettext": Type,
    "is.workflow.actions.text.replace": Shuffle,
    "is.workflow.actions.text.match": Tag,
    "is.workflow.actions.text.split": AlignLeft,
    "is.workflow.actions.math": Calculator,
    "is.workflow.actions.round": Hash,
    "is.workflow.actions.downloadurl": Globe,
    "is.workflow.actions.openurl": Link,
    "is.workflow.actions.showwebpage": Globe,
    "is.workflow.actions.notification": Bell,
    "is.workflow.actions.alert": Bell,
    "is.workflow.actions.ask": MessageSquare,
    "is.workflow.actions.documentpicker.open": File,
    "is.workflow.actions.documentpicker.save": File,
    "is.workflow.actions.date": Calendar,
    "is.workflow.actions.date.format": Calendar,
    "is.workflow.actions.adjustdate": Calendar,
    "is.workflow.actions.conditional": Code2,
    "is.workflow.actions.repeat.count": RefreshCw,
    "is.workflow.actions.repeat.each": List,
    "is.workflow.actions.setvariable": Variable,
    "is.workflow.actions.getvariable": Variable,
    "is.workflow.actions.nothing": Square,
    "is.workflow.actions.delay": Clock,
    "is.workflow.actions.exit": Square,
    "is.workflow.actions.choosefrommenu": Menu,
    "is.workflow.actions.setbrightness": SunMedium,
    "is.workflow.actions.setvolume": Volume2,
    "is.workflow.actions.getbatterylevel": Battery,
    "is.workflow.actions.setclipboard": Copy,
    "is.workflow.actions.share": Share2,
    "is.workflow.actions.sendmessage": MessageSquare,
    "is.workflow.actions.timer": Clock,
};

// Category → color classes for sidebar grouping
export const CATEGORY_COLORS: Record<string, string> = {
    Text: "text-sky-400 bg-sky-400/10",
    Math: "text-green-400 bg-green-400/10",
    Web: "text-blue-400 bg-blue-400/10",
    Notifications: "text-yellow-400 bg-yellow-400/10",
    Files: "text-orange-400 bg-orange-400/10",
    "Date/Time": "text-pink-400 bg-pink-400/10",
    Scripting: "text-purple-400 bg-purple-400/10",
    "Control Flow": "text-red-400 bg-red-400/10",
    Device: "text-teal-400 bg-teal-400/10",
    Sharing: "text-indigo-400 bg-indigo-400/10",
};

export function getActionIcon(identifier: string): LucideIcon {
    return ACTION_ICONS[identifier] ?? Cpu;
}

export function getCategoryColor(category: string): string {
    return CATEGORY_COLORS[category] ?? "text-zinc-400 bg-zinc-400/10";
}
