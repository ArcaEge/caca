import { BlockList, isIP } from 'node:net';

// Which addresses the proxy may connect to: the public internet and nothing
// else. A link is a stranger's, and could name this machine, its neighbours,
// or the address clouds serve their credentials from.

const refused = new BlockList();
for (const [network, bits] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    // Link-local, with the clouds' metadata address, 169.254.169.254.
    ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
    ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
    // Multicast, reserved and broadcast.
    ['224.0.0.0', 4], ['240.0.0.0', 4],
]) refused.addSubnet(network, bits, 'ipv4');

// Only this part of IPv6 is public. The rest holds loopback, link-local,
// unique local and the forms that carry an IPv4 address inside.
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const refused6 = new BlockList();
for (const [network, bits] of [
    // 2001:: holds Teredo, ORCHID and benchmarking; 2002:: is 6to4, which
    // carries an IPv4 address; the others are for documentation.
    ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
]) refused6.addSubnet(network, bits, 'ipv6');

export function isPublic(address) {
    const family = isIP(address);
    if (family === 4) return !refused.check(address, 'ipv4');
    // (An address with a zone, such as fe80::1%eth0, is never public.)
    if (family === 6 && !address.includes('%')) return global6.check(address, 'ipv6') && !refused6.check(address, 'ipv6');
    return false;
}
